"""Strict CDC v6 RBAC Matrix + Facility, Worker & SUP Super Demo Roles."""
from enum import Enum


class Role(str, Enum):
    A1 = "A1"
    A2 = "A2"
    A3 = "A3"
    N1 = "N1"
    N2 = "N2"
    N3 = "N3"
    N4 = "N4"
    W1 = "W1"
    FLIB = "FLIB"
    FSPO = "FSPO"
    FRES = "FRES"
    SUP = "SUP"


ROOM_MANAGERS = {Role.A3, Role.N1, Role.N2, Role.N3, Role.SUP}
MAINTENANCE_MANAGERS = {Role.A3, Role.N1, Role.N2, Role.N3, Role.W1, Role.SUP}
FACILITY_MANAGERS = {Role.A3, Role.N1, Role.N2, Role.N3, Role.FLIB, Role.FSPO, Role.FRES, Role.SUP}
PRIORITY_ADMINS = {Role.N3, Role.SUP}
ALL_ROLES = {
    Role.A1, Role.A2, Role.A3, Role.N1, Role.N2, Role.N3, Role.N4,
    Role.W1, Role.FLIB, Role.FSPO, Role.FRES, Role.SUP,
}


def can_manage_rooms(role: Role) -> bool:
    return role in ROOM_MANAGERS


def can_manage_maintenance(role: Role) -> bool:
    return role in MAINTENANCE_MANAGERS


def can_manage_facility(role: Role, kind: str) -> bool:
    if role in ROOM_MANAGERS:
        return True
    return (
        (kind == "library" and role == Role.FLIB)
        or (kind == "sports" and role == Role.FSPO)
        or (kind == "restaurant" and role == Role.FRES)
    )


def can_book_usage(role: Role, usage: str) -> bool:
    if role == Role.A1:
        return usage in ("usage_libre", "evenement", "reunion")
    if role in (Role.N4, Role.W1):
        return usage in ("reunion", "usage_libre")
    if role in (Role.FLIB, Role.FSPO, Role.FRES):
        return usage in ("evenement", "reunion", "usage_libre")
    return role in ALL_ROLES


def can_arbitrate(role: Role, cross_department: bool) -> bool:
    if role == Role.SUP:
        return True
    if cross_department:
        return role in {Role.N2, Role.N3}
    return role in {Role.A3, Role.N1, Role.N2, Role.N3}


def can_configure_priorities(role: Role) -> bool:
    return role in PRIORITY_ADMINS
