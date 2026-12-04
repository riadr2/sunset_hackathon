import pytest

from app.core.auth import Actor, DEMO_ROLE_DEFAULTS
from app.core.security import Role
from app.services.ai_campus import ask_campus_ai, reset_ai_rate_limit, set_llm_provider
from app.services.ai_tools import execute_tool_with_rbac, tools_for_role_openai


def _actor(role_str: str) -> Actor:
    r = Role(role_str)
    login, name, dept = DEMO_ROLE_DEFAULTS[r]
    return Actor(role=r, login=login, name=name, department=dept)


def test_tool_exposure_strictly_matches_owner_rbac():
    a1_tools = {t["function"]["name"] for t in tools_for_role_openai(Role.A1)}
    a3_tools = {t["function"]["name"] for t in tools_for_role_openai(Role.A3)}
    n3_tools = {t["function"]["name"] for t in tools_for_role_openai(Role.N3)}

    assert "search_rooms" in a1_tools
    assert "submit_fault" in a1_tools
    assert "get_energy_overview" not in a1_tools
    assert "manage_vault_room" not in a1_tools
    assert "list_keys_gear" not in a1_tools
    assert "toggle_emergency_drill" not in a1_tools

    assert {"get_energy_overview", "manage_vault_room", "list_keys_gear", "toggle_emergency_drill"}.issubset(a3_tools)
    assert len(n3_tools) == len(a3_tools)


def test_direct_tool_execution_blocks_unauthorized_roles(db):
    a1 = _actor("A1")
    with pytest.raises(PermissionError):
        execute_tool_with_rbac(db, a1, "manage_vault_room", {"room_code": "ELN-43", "status": "maintenance"})
    with pytest.raises(PermissionError):
        execute_tool_with_rbac(db, a1, "get_energy_overview", {})
    with pytest.raises(PermissionError):
        execute_tool_with_rbac(db, a1, "toggle_emergency_drill", {"active": True})


def test_multi_hop_tool_calling_agent_executes_read_then_proposes_write(db):
    reset_ai_rate_limit()
    calls = []

    def fake_provider(messages, tools):
        calls.append(len(messages))
        if len(calls) == 1:
            return {
                "content": "",
                "engine": "glm:test",
                "tool_calls": [{"name": "get_facility_patrimony", "arguments": {"kind": "restaurant"}}],
            }
        if len(calls) == 2:
            return {
                "content": "I checked the University Restaurant and prepared a fault report for the dishwasher.",
                "engine": "glm:test",
                "tool_calls": [{"name": "submit_fault", "arguments": {"room_code": "AMPHI-01", "equipment": "electricite", "description": "Dishwasher fault"}}],
            }
        return {"content": "Done.", "tool_calls": [], "engine": "glm:test"}

    set_llm_provider(fake_provider)
    try:
        res = ask_campus_ai(db, actor=_actor("A3"), prompt="Check restaurant and report issue", page_context="/facility/restaurant")
        assert res["intent"] == "action_proposal"
        assert res["engine"] == "glm:test"
        assert "get_facility_patrimony" in res["tools_used"]
        assert res["action"]["name"] == "submit_fault"
        assert res["action"]["requires_approval"] is True
    finally:
        set_llm_provider(None)
