"""Strict CDC v6 RBAC Matrix (Pages 2-3):
- A1 Étudiant: Book free-use, report breakdown. NO maintenance/room management.
- A2 Enseignant: Book catch-ups/meetings/exams, report breakdown. NO maintenance/room management.
- A3 Personnel ATS: Room CRUD (SA-02), validate perimeter bookings, plan/close maintenance.
- N1 Chef de Département: Dept room management & regular courses priority, resolve conflicts.
- N2 Faculté: Arbitrate inter-department conflicts, manage faculty rooms.
- N3 Rectorat: Configure priority rules & auto-confirm rules, global view & central registry.
- N4 Directeur de Laboratoire: Partial/read-only booking for lab; NO maintenance management.
"""
from enum import Enum


class Role(str, Enum):
    A1 = "A1"
    A2 = "A2"
    A3 = "A3"
    N1 = "N1"
    N2 = "N2"
    N3 = "N3"
    N4 = "N4"


ROOM_MANAGERS = {Role.A3, Role.N1, Role.N2, Role.N3}
MAINTENANCE_MANAGERS = {Role.A3, Role.N1, Role.N2, Role.N3}
PRIORITY_ADMINS = {Role.N3}
ALL_ROLES = {Role.A1, Role.A2, Role.A3, Role.N1, Role.N2, Role.N3, Role.N4}


def can_manage_rooms(role: Role) -> bool:
    return role in ROOM_MANAGERS


def can_manage_maintenance(role: Role) -> bool:
    return role in MAINTENANCE_MANAGERS


def can_book_usage(role: Role, usage: str) -> bool:
    if role == Role.A1:
        return usage in ("usage_libre", "evenement", "reunion")
    if role == Role.N4:
        return usage in ("reunion", "usage_libre")
    return role in ALL_ROLES


def can_arbitrate(role: Role, cross_department: bool) -> bool:
    if cross_department:
        return role in {Role.N2, Role.N3}
    return role in {Role.A3, Role.N1, Role.N2, Role.N3}


def can_configure_priorities(role: Role) -> bool:
    return role in PRIORITY_ADMINS
