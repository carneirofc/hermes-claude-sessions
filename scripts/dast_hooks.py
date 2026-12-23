"""Schemathesis hooks: aim most calls at sessions that exist, or nearly every call ends in 404."""

import schemathesis
from hypothesis import strategies as st

SEEDS: dict[str, list[str]] = {}


@schemathesis.hook
def before_load_schema(ctx, raw_schema) -> None:
    SEEDS.update(raw_schema.pop("x-seeds"))


# Only in valid calls: Schemathesis expects a refusal for the others.
@schemathesis.hook.apply_to(generation_mode="positive")
def flatmap_case(ctx, case):
    if "session_id" not in (case.path_parameters or {}):
        return st.just(case)

    def aim(pair: tuple[str, str] | None):
        if pair:  # otherwise it keeps what Schemathesis made up
            case.path_parameters["session_id"] = pair[0]
            if "ref" in (case.query or {}):
                case.query["ref"] = pair[1]
        return case

    # Session first, then ref: a session with many entries is not picked more often.
    known = st.sampled_from(list(SEEDS)).flatmap(
        lambda session: st.tuples(st.just(session), st.sampled_from(SEEDS[session] or ["0.0"]))
    )
    return st.one_of(known, known, known, known, st.none()).map(aim)
