"""M2 Reservation Engine — RE-01..07, W1, W3, AP-02."""
from __future__ import annotations

from email.message import EmailMessage
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.auth import Actor
from app.core.config import settings
from app.core.security import Role, can_arbitrate, can_book_usage
from app.models import AuditEntry, DemoUser, Notification, PriorityRule, Reservation, Room
from app.services.search import as_utc

BLOCKING = ("demandee", "confirmee")
DEFAULT_RANKS = {
    "cours_regulier": 1,
    "examen": 2,
    "evenement": 3,
    "reunion": 4,
    "usage_libre": 5,
}


class BookingError(Exception):
    def __init__(
        self,
        code: int,
        message: str,
        conflict: dict | None = None,
        alternatives: list | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.conflict = conflict or {}
        self.alternatives = alternatives or []


def get_priority_map(db: Session) -> dict[str, PriorityRule]:
    rows = list(db.execute(select(PriorityRule)).scalars())
    return {r.usage_type: r for r in rows}


def _rank_of(pmap: dict[str, PriorityRule], usage: str) -> int:
    if usage in pmap:
        return pmap[usage].rank
    return DEFAULT_RANKS.get(usage, 5)


def _auto_confirm(pmap: dict[str, PriorityRule], usage: str) -> bool:
    return bool(pmap[usage].auto_confirm) if usage in pmap else False


def notify_all_channels(db: Session, login: str, subject: str, body: str, link: str = "") -> None:
    """Page 8 + RE-06: In-app (mandatory) + Email test outbox/SMTP + Simulated SMS log."""
    for ch in ("in_app", "email", "sms"):
        db.add(Notification(login=login, channel=ch, subject=subject, body=body, link=link))
    if settings.smtp_host:
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = "r13-sunset@univ-annaba.dz"
            msg["To"] = login
            msg.set_content(body)
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=1.0) as s:
                s.send_message(msg)
        except Exception:
            pass


def add_audit(db: Session, actor_login: str, actor_role: str, action: str, entity: str, entity_id: str, detail: str = "") -> None:
    db.add(
        AuditEntry(
            actor=actor_login,
            actor_role=actor_role,
            action=action,
            entity=entity,
            entity_id=entity_id,
            detail=detail,
        )
    )


def _blocking_overlap(db: Session, room_code: str, start: datetime, end: datetime) -> Reservation | None:
    return (
        db.execute(
            select(Reservation).where(
                Reservation.room_code == room_code,
                Reservation.status.in_(BLOCKING),
                Reservation.starts_at < end,
                Reservation.ends_at > start,
            )
        )
        .scalars()
        .first()
    )


def find_alternatives(
    db: Session,
    room: Room,
    start: datetime,
    end: datetime,
    need: int,
    equipment: list[str],
    limit: int = 3,
) -> list[dict[str, Any]]:
    """RE-03: Returns >= 3 compatible alternative rooms or adjacent slots."""
    out: list[dict[str, Any]] = []
    wanted = set(equipment)

    others = db.execute(
        select(Room)
        .where(
            Room.code != room.code,
            Room.status == "disponible",
            Room.capacity_max >= need,
        )
        .order_by(Room.capacity_nom)
    ).scalars()

    for other in others:
        eq_ok = all(getattr(other, f"equip_{k}", False) for k in wanted)
        if not eq_ok:
            continue
        if _blocking_overlap(db, other.code, start, end) is None:
            out.append(
                {
                    "kind": "room",
                    "room_code": other.code,
                    "room_name": other.name,
                    "capacity": other.capacity_nom,
                    "starts_at": start.isoformat(),
                    "ends_at": end.isoformat(),
                    "why": f"Salle compatible libre ({other.building_code}, {other.capacity_nom} pl.)",
                }
            )
        if len(out) >= limit:
            return out

    gap = end - start
    for offset in (1, -1, 2, -2):
        s2, e2 = start + offset * gap, end + offset * gap
        if room.status == "disponible" and _blocking_overlap(db, room.code, s2, e2) is None:
            tag = "suivant" if offset > 0 else "précédent"
            out.append(
                {
                    "kind": "slot",
                    "room_code": room.code,
                    "room_name": room.name,
                    "capacity": room.capacity_nom,
                    "starts_at": s2.isoformat(),
                    "ends_at": e2.isoformat(),
                    "why": f"Créneau {tag} dans {room.code}",
                }
            )
        if len(out) >= limit:
            break
    return out[:limit]


def create_reservation(
    db: Session,
    *,
    actor: Actor,
    room_code: str,
    start: datetime,
    end: datetime,
    usage: str,
    effectif: int,
    motive: str,
    group_name: str = "",
    teacher: str = "",
    equipment: list[str] | None = None,
    source: str = "UI",
    idempotency_key: str | None = None,
) -> Reservation:
    start_u, end_u = as_utc(start), as_utc(end)
    if end_u <= start_u:
        raise BookingError(422, "Le créneau est invalide : fin avant début")
    if not can_book_usage(actor.role, usage):
        raise BookingError(403, f"Le rôle {actor.role.value} ne peut pas réserver pour l'usage « {usage} »")

    # AP-02 Idempotence
    if idempotency_key:
        prior = db.execute(
            select(Reservation).where(Reservation.idempotency_key == idempotency_key)
        ).scalar_one_or_none()
        if prior:
            return prior

    room = db.execute(select(Room).where(Room.code == room_code)).scalar_one_or_none()
    if not room:
        raise BookingError(404, f"Salle {room_code} inconnue")

    if actor.role == Role.N4 and room.space_type not in ("labo", "tp") and room.department != actor.department:
        raise BookingError(
            403,
            f"Acces partiel N4 : reservation limitee aux laboratoires ou au departement {actor.department}",
        )

    # RE-01: Capacity limit check
    if effectif > room.capacity_max:
        raise BookingError(
            422,
            f"Effectif ({effectif}) supérieur à la capacité maximale ({room.capacity_max}) de {room_code} (RE-01)",
        )

    eq_list = equipment or []
    # RE-02(b): Maintenance check
    if room.status == "maintenance":
        raise BookingError(
            409,
            f"La salle {room_code} est actuellement en maintenance (RE-02)",
            conflict={"type": "maintenance"},
            alternatives=find_alternatives(db, room, start_u, end_u, effectif, eq_list),
        )

    # RE-02(c): Equipment check
    missing = [k for k in eq_list if not getattr(room, f"equip_{k}", False)]
    if missing:
        raise BookingError(
            409,
            f"Équipement(s) manquant(s) dans {room_code} : {', '.join(missing)} (RE-02)",
            conflict={"type": "equipment", "missing": missing},
            alternatives=find_alternatives(db, room, start_u, end_u, effectif, eq_list),
        )

    pmap = get_priority_map(db)
    now_iso = datetime.now(timezone.utc).isoformat()

    # RE-02(a) & RE-04: Overlap check
    clash = _blocking_overlap(db, room_code, start_u, end_u)
    if clash:
        req_rank = _rank_of(pmap, usage)
        clash_rank = _rank_of(pmap, clash.usage)
        if req_rank < clash_rank:
            # RE-04 Arbitrage triggered!
            cross_dept = actor.department != clash.department
            arb_level = "N2" if cross_dept else "A3_N1"
            tl = [
                {"step": "Demande", "at": now_iso, "done": True, "actor": actor.login},
                {"step": "Contrôle & Priorité", "at": now_iso, "done": True, "actor": f"Priorité {usage} > {clash.usage}"},
                {"step": f"Arbitrage ({arb_level})", "at": None, "done": False, "actor": ""},
                {"step": "Décision finale", "at": None, "done": False, "actor": ""},
            ]
            res = Reservation(
                room_code=room.code,
                starts_at=start_u,
                ends_at=end_u,
                motive=motive,
                group_name=group_name,
                teacher=teacher,
                usage=usage,
                effectif=effectif,
                required_equipment=eq_list,
                demandeur=actor.login,
                department=actor.department,
                status="arbitrage",
                arbitrage_required=True,
                arbitrage_level=arb_level,
                displaced_reservation_id=clash.id,
                source=source,
                idempotency_key=idempotency_key,
                qr_token=f"R13-{secrets.token_hex(6).upper()}",
                workflow_timeline=tl,
            )
            db.add(res)
            db.flush()

            notify_all_channels(
                db, actor.login,
                f"Arbitrage engagé — {room.code}",
                f"Votre demande ({usage}) est prioritaire sur #{clash.id} ({clash.usage}). En attente d'arbitrage {arb_level}.",
                f"/reservations/{res.id}",
            )
            notify_all_channels(
                db, clash.demandeur,
                f"Conflit de priorité sur votre créneau — {room.code}",
                f"Une demande plus prioritaire ({usage}) demande votre créneau du {start_u:%d/%m %H:%M}. Arbitrage {arb_level} en cours.",
                f"/reservations/{clash.id}",
            )
            arb_target = "doyen@univ-annaba.dz" if cross_dept else "benali@univ-annaba.dz"
            notify_all_channels(
                db, arb_target,
                f"Arbitrage requis ({arb_level}) — {room.code}",
                f"Conflit : {usage} (#{res.id}) vs {clash.usage} (#{clash.id}) le {start_u:%d/%m %H:%M}.",
                "/maintenance",
            )
            add_audit(db, actor.login, actor.role.value, "reservation.arbitrage_opened", "reservation", str(res.id), f"{usage} > {clash.usage} ({arb_level})")
            return res

        raise BookingError(
            409,
            f"Conflit : {room_code} est déjà réservée sur ce créneau ({clash.usage}) (RE-02)",
            conflict={"type": "overlap", "clashing_id": clash.id, "clashing_usage": clash.usage},
            alternatives=find_alternatives(db, room, start_u, end_u, effectif, eq_list),
        )

    # Normal booking creation
    auto_ok = _auto_confirm(pmap, usage)
    status = "confirmee" if auto_ok else "demandee"
    tl = [
        {"step": "Demande", "at": now_iso, "done": True, "actor": actor.login},
        {"step": "Contrôle & Priorité", "at": now_iso, "done": True, "actor": "Système R13"},
        {"step": "Décision", "at": now_iso if auto_ok else None, "done": auto_ok, "actor": "Auto-validation" if auto_ok else ""},
    ]
    res = Reservation(
        room_code=room.code,
        starts_at=start_u,
        ends_at=end_u,
        motive=motive,
        group_name=group_name,
        teacher=teacher,
        usage=usage,
        effectif=effectif,
        required_equipment=eq_list,
        demandeur=actor.login,
        department=actor.department,
        status=status,
        source=source,
        idempotency_key=idempotency_key,
        qr_token=f"R13-{secrets.token_hex(6).upper()}",
        workflow_timeline=tl,
    )
    try:
        savepoint = db.begin_nested()
        db.add(res)
        db.flush()
        savepoint.commit()
    except IntegrityError:
        savepoint.rollback()
        winner = _blocking_overlap(db, room_code, start_u, end_u)
        if winner and _rank_of(pmap, usage) < _rank_of(pmap, winner.usage):
            cross_dept = actor.department != winner.department
            arb_level = "N2" if cross_dept else "A3_N1"
            res.status = "arbitrage"
            res.arbitrage_required = True
            res.arbitrage_level = arb_level
            res.displaced_reservation_id = winner.id
            db.add(res)
            db.flush()
            return res
        raise BookingError(
            409,
            f"Conflit concurrent détecté sur {room_code} (RE-02)",
            conflict={"type": "concurrent_overlap"},
            alternatives=find_alternatives(db, room, start_u, end_u, effectif, eq_list),
        )

    notify_all_channels(
        db, actor.login,
        f"Réservation {status} — {room.code}",
        f"Votre demande ({usage}) pour {room.code} le {start_u:%d/%m %H:%M} est « {status} ».",
        f"/reservations/{res.id}",
    )
    add_audit(db, actor.login, actor.role.value, "reservation.created", "reservation", str(res.id), f"{room.code} {usage} ({status})")
    return res


def decide_reservation(
    db: Session, res_id: int, decision: str, motif: str, actor: Actor
) -> Reservation:
    res = db.get(Reservation, res_id)
    if not res:
        raise BookingError(404, f"Réservation #{res_id} introuvable")
    if decision not in ("confirmee", "refusee", "annulee"):
        raise BookingError(422, f"Décision invalide : {decision}")

    if decision == "annulee" and actor.login == res.demandeur:
        pass  # requester can cancel their own booking
    else:
        cross = res.arbitrage_level == "N2"
        if not can_arbitrate(actor.role, cross_department=cross):
            needed = "N2/N3 (conflit inter-départements)" if cross else "A3/N1/N2/N3"
            raise BookingError(403, f"Décision réservée à {needed}")

    if decision == "refusee" and not motif.strip():
        raise BookingError(422, "Le motif de refus est obligatoire (W1)")

    now_iso = datetime.now(timezone.utc).isoformat()
    tl = [dict(s) for s in (res.workflow_timeline or [])]

    # Handle priority arbitrage settlement (RE-04)
    if res.status == "arbitrage" and res.displaced_reservation_id and decision == "confirmee":
        displaced = db.get(Reservation, res.displaced_reservation_id)
        if displaced and displaced.status in BLOCKING:
            displaced.status = "annulee"
            displaced.refus_motif = motif.strip() or f"Déplacé par arbitrage prioritaire (#{res.id} — {res.usage})"
            d_tl = [dict(s) for s in (displaced.workflow_timeline or [])]
            d_tl.append({"step": "Déplacée par arbitrage", "at": now_iso, "done": True, "actor": actor.login})
            displaced.workflow_timeline = d_tl
            flag_modified(displaced, 'workflow_timeline')
            db.flush()

            room = db.execute(select(Room).where(Room.code == displaced.room_code)).scalar_one()
            alts = find_alternatives(db, room, as_utc(displaced.starts_at), as_utc(displaced.ends_at), displaced.effectif, displaced.required_equipment or [])
            alt_text = ", ".join(f"{a['room_code']} ({a['starts_at'][11:16]})" for a in alts[:3]) or "aucune"
            notify_all_channels(
                db, displaced.demandeur,
                f"Réservation déplacée — {displaced.room_code}",
                f"Votre créneau du {as_utc(displaced.starts_at):%d/%m %H:%M} a été réattribué à une demande prioritaire ({res.usage}). Alternatives : {alt_text}.",
                f"/reservations/{displaced.id}",
            )
            add_audit(db, actor.login, actor.role.value, "reservation.arbitrage_displaced", "reservation", str(displaced.id), f"Remplacée par #{res.id}")

        for step in tl:
            if step["step"].startswith("Arbitrage"):
                step["at"] = now_iso
                step["done"] = True
                step["actor"] = actor.login

    res.status = decision
    res.arbitrage_required = False
    if decision == "refusee":
        res.refus_motif = motif.strip()

    for step in tl:
        if step["step"].startswith("Décision"):
            step["at"] = now_iso
            step["done"] = True
            step["actor"] = actor.login
    res.workflow_timeline = tl
    flag_modified(res, 'workflow_timeline')

    try:
        db.flush()
    except IntegrityError:
        raise BookingError(409, f"Impossible de confirmer : conflit horaire actif dans {res.room_code}")

    notify_all_channels(
        db, res.demandeur,
        f"Réservation {res.status} — {res.room_code}",
        f"Votre réservation #{res.id} du {as_utc(res.starts_at):%d/%m %H:%M} est « {res.status} »"
        + (f" — Motif : {res.refus_motif}" if res.refus_motif else "."),
        f"/reservations/{res.id}",
    )
    add_audit(db, actor.login, actor.role.value, f"reservation.{decision}", "reservation", str(res.id), motif)
    return res


def create_series(
    db: Session,
    *,
    actor: Actor,
    room_code: str,
    start: datetime,
    end: datetime,
    weeks: int,
    usage: str,
    effectif: int,
    motive: str,
    group_name: str = "",
    teacher: str = "",
    equipment: list[str] | None = None,
    source: str = "R2",
) -> dict[str, Any]:
    """RE-07 / W3: Reserves free weekly occurrences across semester, lists conflicts."""
    series_id = secrets.token_hex(6).upper()
    created: list[int] = []
    conflicts: list[dict[str, Any]] = []
    room_obj = db.execute(select(Room).where(Room.code == room_code)).scalar_one_or_none()
    for w in range(weeks):
        s = as_utc(start) + timedelta(weeks=w)
        e = as_utc(end) + timedelta(weeks=w)
        try:
            res = create_reservation(
                db,
                actor=actor,
                room_code=room_code,
                start=s,
                end=e,
                usage=usage,
                effectif=effectif,
                motive=motive,
                group_name=group_name,
                teacher=teacher,
                equipment=equipment,
                source=source,
            )
            res.series_id = series_id
            created.append(res.id)
        except BookingError as exc:
            alts = exc.alternatives or (
                find_alternatives(db, room_obj, s, e, effectif, equipment or [], limit=3)
                if room_obj
                else []
            )
            conflicts.append(
                {
                    "week": w + 1,
                    "starts_at": s.isoformat(),
                    "ends_at": e.isoformat(),
                    "reason": exc.message,
                    "alternatives": alts,
                }
            )
    add_audit(db, actor.login, actor.role.value, "reservation.series", "reservation", series_id, f"{len(created)} créées, {len(conflicts)} conflits")
    return {"series_id": series_id, "created": created, "conflicts": conflicts}


def notify_impacted_by_maintenance(
    db: Session, room: Room, start: datetime, end: datetime, reason: str
) -> list[dict[str, Any]]:
    """MA-04: Finds all active bookings overlapping maintenance window, alerts holders + proposes alternatives."""
    impacted = list(
        db.execute(
            select(Reservation).where(
                Reservation.room_code == room.code,
                Reservation.status.in_(BLOCKING),
                Reservation.starts_at < end,
                Reservation.ends_at > start,
            )
        ).scalars()
    )
    logins = {u.login for u in db.execute(select(DemoUser)).scalars()}
    report: list[dict[str, Any]] = []
    for res in impacted:
        alts = find_alternatives(db, room, as_utc(res.starts_at), as_utc(res.ends_at), res.effectif, res.required_equipment or [])
        alt_summary = ", ".join(a["room_code"] for a in alts[:3]) or "aucune"
        target = res.demandeur if res.demandeur in logins else "mansouri@univ-annaba.dz"
        notify_all_channels(
            db, target,
            f"Alerte maintenance — {room.code}",
            f"Votre réservation #{res.id} ({res.motive}, {as_utc(res.starts_at):%d/%m %H:%M}) est impactée : {reason}. Alternatives : {alt_summary}.",
            f"/reservations/{res.id}",
        )
        report.append({"reservation_id": res.id, "motive": res.motive, "demandeur": res.demandeur, "alternatives": alts})
    return report
