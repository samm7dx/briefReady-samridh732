from __future__ import annotations

from app.schemas.brief import CandidateFinding, FindingCategory, FindingState
from app.services.evidence import locate_exact_quote, verify_candidate_findings


def test_unicode_code_point_offsets_non_bmp_combining_rtl_crlf() -> None:
    # Astral emoji before, inside, and after quote + CRLF + combining mark + RTL
    src = "🚀 Build cafe\u0301 🎉 website \r\nمرحبا quickly! 🔥"
    for quote in ("cafe\u0301 🎉 website", "website", "مرحبا", "quickly"):
        located = locate_exact_quote(src, quote)
        assert located is not None
        start, end, is_ambig = located
        assert src[start:end] == quote
        assert is_ambig is False


def test_repeated_quote_logs_ambiguous_span() -> None:
    src = "Build a website and another website."
    res = verify_candidate_findings(
        src,
        [
            CandidateFinding(
                field_id="deliverables",
                category="confirmed",
                title="Website requested",
                description="The client asked for a website.",
                quotes=["website"],
            )
        ],
    )
    assert len(res.findings) == 1
    ev = res.findings[0].evidence[0]
    assert src[ev.start:ev.end] == "website"
    assert ev.start == 8
    assert any(r.code == "AMBIGUOUS_SPAN" for r in res.review_items)


def test_unsupported_confirmed_claim_is_never_confirmed_and_logged() -> None:
    src = "Build a modern website quickly."
    res = verify_candidate_findings(
        src,
        [
            CandidateFinding(
                field_id="budget",
                category="confirmed",
                title="Confirmed budget of $50,000",
                description="Client approved $50,000.",
                quotes=["approved budget is $50,000"],
            )
        ],
    )
    assert res.findings == []
    assert len(res.review_items) == 1
    assert res.review_items[0].code == "EVIDENCE_NOT_FOUND"


def test_semantic_number_mismatch_downgrades_confirmed_to_unclear() -> None:
    src = "Build a website for our shop."
    res = verify_candidate_findings(
        src,
        [
            CandidateFinding(
                field_id="pages_scope",
                category="confirmed",
                title="Website with 12 pages",
                description="Build a 12-page website.",
                quotes=["website"],
            )
        ],
    )
    assert len(res.findings) == 1
    f = res.findings[0]
    assert f.category == FindingCategory.UNCLEAR
    assert f.state == FindingState.NEEDS_REVIEW
    assert any(r.code == "SEMANTIC_REVIEW" for r in res.review_items)
