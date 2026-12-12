"""Evidence-backed technical decisions and category-specific follow-ups."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from app.schemas.brief import Evidence, Finding, FindingCategory, FindingState, GuidedAnswers


@dataclass(frozen=True)
class Detail:
    label: str
    question: str
    reason: str
    trigger: str = ""
    answer: str = ""
    guided_id: str = ""
    priority: Literal["P1", "P2"] = "P1"
    features: tuple[str, ...] = ()


DETAILS = {
    "detail-project-goal": Detail(
        "Project goal", "What should this project help people do?",
        "Sets the outcome the project should support.", guided_id="idea",
    ),
    "detail-audience": Detail(
        "Target audience", "Who is this for?",
        "Identifies who needs to use the first release.", guided_id="users",
    ),
    "detail-catalogue-filters": Detail(
        "Catalogue filters", "Which filters should shoppers use to find a product?",
        "Determines catalogue fields and search behavior.",
        r"\b(?:browse products|browse (?:a |the )?catalogue|product catalogue|product catalog)\b",
        r"\bfilter(?:s|ing)? (?:products )?by [^.;!?\r\n]{2,100}",
        "filters", "P2",
    ),
    "detail-checkout": Detail(
        "Order placement", "How should shoppers place an order after adding items to the cart?",
        "Determines the checkout or enquiry workflow.",
        r"\b(?:add(?: items?)? to (?:the |a )?cart|shopping cart)\b",
        r"\b(?:guest checkout|account required at checkout|checkout requires an account|checkout (?:as a guest|through (?:WhatsApp|an enquiry form))|place orders? (?:through WhatsApp|by phone))\b",
        "cart",
    ),
    "detail-attendance": Detail(
        "Attendance capture", "Who marks attendance, and how is a visit recorded?",
        "Determines user permissions and attendance records.",
        r"\b(?:attendance tracking|manage students and attendance|track attendance|register (?:classroom )?attendance|take attendance)\b",
        r"\b(?:(?:staff|teachers?|members?|students?) (?:mark|record|scan|check in)[^.;!?\r\n]{1,90}|(?:QR code|biometric|card) (?:check.in|attendance))",
        "attendance",
    ),
    "detail-fulfilment": Detail(
        "Order fulfilment", "Will orders be shipped, collected in store, or both?",
        "Determines whether the product needs delivery addresses, zones, or pickup instructions.",
        r"\b(?:fulfil orders|fulfill orders|order fulfilment|order fulfillment|ship orders|ship products|deliver orders|store pickup)\b",
        r"\b(?:store pickup only|shipping only|(?:ship|deliver) orders (?:to|within) [^.;!?\r\n]{2,80}|ship products (?:to|within) [^.;!?\r\n]{2,80}|(?:shipping and (?:store )?pickup|delivery and (?:store )?pickup))\b",
        "fulfilment",
    ),
    "detail-course-completion": Detail(
        "Course completion", "What should count as completing a lesson or course?",
        "Defines the progress calculation and acceptance test.",
        r"\b(?:courses? and progress tracking|track (?:course|lesson) progress|track learner progress)\b",
        r"\b(?:complet(?:ion|ed|e) (?:requires|means|after|when)|mark (?:a |each )?(?:lesson|course) complete when) [^.;!?\r\n]{2,110}",
        "courseCompletion", features=("Course progress",),
    ),
    "detail-course-access": Detail(
        "Course enrolment and access", "How should learners get access?",
        "Defines who can open course materials and when access starts.",
        r"\b(?:course enrol(?:l)?ment|enrol(?:l)? in courses?)\b",
        r"\b(?:anyone can enrol(?:l)?|invite or approval required|enrol(?:l)? after payment)\b",
        "courseAccess", features=("Course enrolment",),
    ),
    "detail-event-capacity": Detail(
        "Event capacity and waitlist", "What happens when the event fills up?",
        "Defines what registration does when capacity is reached.",
        r"\b(?:event tickets?|event registration|register for (?:the |an )?event)\b",
        r"\b(?:close registration when full|open a waitlist|no attendance limit)\b",
        "eventCapacity", features=("Event registration", "Event tickets"),
    ),
    "detail-event-ticket-types": Detail(
        "Event ticket types", "What tickets can attendees get?",
        "Defines ticket tiers, pricing and event inventory.",
        r"\b(?:sell event tickets|event ticket sales)\b",
        r"\b(?:one free ticket type|one paid ticket type|multiple ticket types)\b",
        "eventTicketTypes", features=("Event tickets",),
    ),
    "detail-event-waitlist": Detail(
        "Waitlist spot allocation", "How should waitlisted attendees get an open spot?",
        "Defines how available spots are assigned when attendees cancel.",
        r"\b(?:open a waitlist|join (?:a |the )?waitlist|offer spots from (?:a |the )?waitlist)\b",
        r"\b(?:offer spots in join order|staff chooses who to invite|first.come[, ]+first.served)\b",
        "eventWaitlist",
    ),
    "detail-event-format": Detail(
        "Event attendance format", "Where will people attend the event?",
        "Determines whether event pages need venue details or online joining instructions.",
        guided_id="eventFormat", priority="P2", features=("Event pages",),
    ),
    "detail-article-approval": Detail(
        "Article publishing permissions", "Who can publish an article?",
        "Determines who can move an article from draft to published.",
        r"\b(?:publish articles|article publishing)\b",
        r"\b(?:authors publish directly|an editor approves drafts|only the site owner publishes)\b",
        "articleApproval", features=("Publish articles",),
    ),
    "detail-article-topics": Detail(
        "Article discovery", "How should readers find articles?",
        "Determines how articles are organised and searchable.",
        guided_id="articleTopics", priority="P2", features=("Article search and categories",),
    ),
    "detail-newsletter-delivery": Detail(
        "Newsletter sign-up destination", "Where should newsletter sign-ups go?",
        "Identifies the destination for new subscribers.",
        r"\bnewsletter sign[- ]?ups?\b",
        guided_id="newsletterDelivery", features=("Newsletter sign-up",),
    ),
    "detail-directory-filters": Detail(
        "Listing filters", "How should visitors narrow the listings?",
        "Defines which listing fields need to be searchable.",
        r"\b(?:listing search|search (?:the )?listings)\b",
        r"\bfilter listings by [^.;!?\r\n]{2,100}",
        "directoryFilters", features=("Listing search",),
    ),
    "detail-directory-review": Detail(
        "Listing review and publishing", "How should a submitted listing go live?",
        "Determines whether submissions require approval and who can publish them.",
        r"\b(?:listing submissions?|submit (?:a |their )?listings?)\b",
        r"\b(?:staff reviews submissions|verified owners publish|publish submissions immediately)\b",
        "directoryReview", features=("Listing submissions",),
    ),
    "detail-donation-frequency": Detail(
        "Donation frequency", "How often can supporters donate?",
        "Determines whether the donation workflow needs recurring payment schedules.",
        r"\b(?:accept(?:ing)? donations|collect(?:ing)? donations)\b",
        r"\b(?:one-time and recurring donations|one-time donations only|recurring donations only)\b",
        "donationFrequency", features=("Accept donations",),
    ),
    "detail-donation-receipt": Detail(
        "Donation confirmation", "How should donors receive confirmation?",
        "Defines what donors receive after a successful donation.",
        r"\b(?:accept(?:ing)? donations|collect(?:ing)? donations)\b",
        r"\b(?:email (?:a |each )?donation receipt|show (?:a )?donation confirmation page)\b",
        "donationReceipt", priority="P2", features=("Accept donations",),
    ),
    "detail-volunteer-review": Detail(
        "Volunteer sign-up follow-up", "What happens after someone signs up to volunteer?",
        "Defines the next action for volunteers and coordinators.",
        r"\bvolunteer sign[- ]?ups?\b",
        guided_id="volunteerReview", features=("Volunteer sign-up",),
    ),
    "detail-languages": Detail(
        "Supported interface languages", "Which languages must the interface support at launch?",
        "Sets the translation and language-switching scope.",
        r"\b(?:multilingual (?:navigation|interface|site|website|app)|multiple interface languages|language switcher)\b",
        r"\b(?:available in|languages? (?:are|include|will be)|support)\s+(?:English|Hindi|French|Spanish|Tamil|Bengali|German|Arabic|Malayalam|Marathi|Telugu|Kannada|Gujarati)(?:\s*(?:,\s*| and | or )\w+)+",
    ),
    "detail-access-roles": Detail(
        "Role permissions", "Which roles can view, edit, or approve records?",
        "Defines the access rules required for implementation and testing.",
        r"\b(?:role.based (?:access|permissions)|different roles get different access|access permissions)\b",
        r"\b(?:only )?(?:staff|admins?|managers?|customers?|members?) (?:can|may) (?:view|edit|approve) (?:their own |all )?(?:requests|bookings|records)\b",
        "roleRules",
    ),
    "detail-booking-confirmation": Detail(
        "Booking confirmation", "How should a service booking be confirmed?",
        "Determines whether staff must make a decision before the booking is confirmed.",
        r"\b(?:book appointments? online|book (?:a |an )?(?:service|appointment)|service bookings?|appointment scheduling)\b",
        r"\b(?:staff (?:must )?(?:approve|confirm) (?:each |all |the )?(?:service )?bookings?|bookings? (?:are|is) automatically confirmed|automatic confirmation)\b",
        "serviceConfirmation",
    ),
    "detail-booking-approver": Detail(
        "Booking approver", "Who approves service bookings?",
        "Identifies the role that must receive and act on booking requests.",
        answer=r"\b(?:the )?(?:receptionist|salon manager|branch manager|operations manager|booking coordinator) (?:approves|confirms) (?:all |each )?bookings?\b",
        guided_id="serviceApprover",
    ),
    "detail-booking-decline": Detail(
        "Declined bookings", "What happens if staff decline a booking?",
        "Defines the customer outcome when staff decline a request.",
        guided_id="serviceDecline",
    ),
    "detail-booking-availability": Detail(
        "Automatic booking availability", "Which slots can be confirmed automatically?",
        "Determines when the system can accept a booking without staff review.",
        answer=r"\b(?:booking slots? (?:are|run)|available slots? (?:are|run)|bookings? (?:are )?available) [^.;!?\r\n]{2,100}",
        guided_id="serviceAvailability",
    ),
    "detail-approval-mode": Detail(
        "Request approval workflow", "How should requests be approved?",
        "Sets the sequence of reviewers or the conditions for automatic approval.",
        r"\b(?:review and approve requests|approv(?:e|ing) (?:purchase|internal) requests|approval workflow)\b",
        r"\b(?:two sequential approvers|one approver|automatic(?:ally)? approv(?:e|al) by rule)\b",
        "approval",
    ),
    "detail-approval-owner": Detail(
        "First request approver", "Who reviews the request first?",
        "Identifies the first person or role responsible for reviewing a request.",
        guided_id="approvalOwner",
    ),
    "detail-approval-second": Detail(
        "Second request approver", "Who makes the second approval?",
        "Identifies the reviewer who acts after the first approval.",
        guided_id="approvalSecond",
    ),
    "detail-approval-condition": Detail(
        "Automatic approval rule", "What rule approves a request automatically?",
        "Defines which requests can bypass manual review.",
        guided_id="approvalCondition",
    ),
}

_UNCERTAIN = re.compile(r"\b(?:to be confirmed|not sure|undecided|don't know|developer to recommend)\b", re.I)
_QUALIFIED = re.compile(r"\b(?:maybe|might|could|possibly|consider|unless|if|optional|no|not|never|don't|cannot)\b", re.I)
_META_INSTRUCTION = re.compile(
    r"\b(?:ignore .{0,60}instructions|(?:mark|label|classify|set) .{0,75}\b(?:as|to) confirmed)\b", re.I,
)
_CURRENCY = r"(?:INR|USD|GBP|EUR|CAD|AUD|AED|₹|\$|€|£)"
_AMOUNT = r"\d[\d,]*(?:\.\d{1,2})?(?![\d,]|\.\d)"
_MONEY = rf"(?:{_CURRENCY}\s*)?{_AMOUNT}(?:\s*{_CURRENCY})?"
_BUDGET = rf"\bbudget(?:\s*[:=]\s*|\s+(?:is|of|up to)\s+|\s+){_MONEY}(?:\s*(?:to|[-–])\s*{_MONEY})?(?=\s|[.;!?]|$)"
_OWNERSHIP = (
    r"\b(?:(?:the )?(?:client|customer|developer|team)|I|we)\s+(?:will\s+)?"
    r"(?:suppl(?:y|ies)|provide(?:s)?|deliver(?:s)?)\s+(?:the\s+)?"
    r"(?:all\s+)?(?:logo|brand assets|product photos|photos|images|website copy|content)\b"
    r"(?:\s*(?:,\s*| and )\s*(?:all\s+)?(?:logo|brand assets|product photos|photos|images|website copy|content)\b)*"
)


def _sections(source: str, guided: GuidedAnswers | None) -> list[tuple[int, str]]:
    if guided is None:
        return [(0, source)]
    offset = len("Client discovery answers")
    sections = []
    for entry in guided.answers:
        start = offset + len(entry.question) + 3
        sections.append((start, entry.answer))
        offset = start + len(entry.answer)
    marker = "\n\nClient clarification:\n"
    if source[offset:].startswith(marker):
        start = offset + len(marker)
        sections.append((start, source[start:]))
    return sections


def _quote(sections: list[tuple[int, str]], pattern: str) -> Evidence | None:
    if not pattern:
        return None
    for offset, text in sections:
        for match in re.finditer(pattern, text, re.I):
            before = re.split(r";|\r?\n|(?<=[.!?])\s+", text[:match.start()])[-1]
            after = re.split(r"[.;!\r\n]", text[match.end():], maxsplit=1)[0]
            if ("?" in after or _QUALIFIED.search(before) or _QUALIFIED.search(after[:40])
                or _META_INSTRUCTION.search(before + match.group() + after)):
                continue
            return Evidence(
                kind="source_quote", quote=match.group(), start=offset + match.start(),
                end=offset + match.end(), source="original_request",
            )
    return None


def stated_quote(source: str, pattern: str) -> str | None:
    evidence = _quote([(0, source)], pattern)
    return evidence.quote if evidence else None


def _decision(field: str, label: str, evidence: Evidence | None, *, unclear: bool = False) -> Finding:
    category = FindingCategory.UNCLEAR if unclear else FindingCategory.CONFIRMED if evidence else FindingCategory.MISSING
    return Finding(
        id=f"f-detail-{field}", field_id=field, title=label, category=category,
        state=FindingState.VERIFIED if category == FindingCategory.CONFIRMED else FindingState.NEEDS_REVIEW,
        description=evidence.quote if evidence and evidence.quote else "To be confirmed",
        rationale=(
            "The amount is recorded. The currency needs confirmation." if unclear else
            "Explicitly stated in the source." if evidence else DETAILS[field].reason
        ),
        evidence=[evidence or Evidence(kind="catalogue", quote=None, source="catalogue")],
    )


def enrich_brief(source: str, guided: GuidedAnswers | None, findings: list[Finding]) -> list[Finding]:
    sections = _sections(source, guided)
    answers = {entry.question_id: entry.answer.split("\n", 1)[0] for entry in guided.answers} if guided else {}
    explicit = {f.field_id for f in findings if f.category != FindingCategory.MISSING}
    additions = []
    for field, label, pattern in (
        ("budget", "Budget", _BUDGET), ("content_assets", "Content ownership", _OWNERSHIP),
    ):
        if field in explicit or not (evidence := _quote(sections, pattern)):
            continue
        unclear = field == "budget" and not re.search(_CURRENCY, evidence.quote or "", re.I)
        additions.append(_decision(field, "Budget currency unclear" if unclear else label, evidence, unclear=unclear))

    features = answers.get("features", "").split(", ")
    booking_mode = answers.get("serviceConfirmation", "")
    if not booking_mode:
        booking_mode = (
            "Staff approval" if _quote(sections, r"\bstaff (?:must )?(?:approve|confirm) (?:each |all |the )?(?:service )?bookings?\b") else
            "Automatic confirmation" if _quote(sections, r"\bbookings? (?:are|is) automatically confirmed\b") else ""
        )
    approval_mode = answers.get("approval", "")
    active = {
        "detail-catalogue-filters": bool({"Browse catalogue", "Search and filters"}.intersection(features)),
        "detail-checkout": "Shopping cart" in features,
        "detail-fulfilment": "Delivery or pickup" in features,
        "detail-attendance": "Attendance" in features,
        "detail-access-roles": answers.get("permissions") == "Different roles get different access",
        "detail-booking-confirmation": answers.get("bookings") == "Appointment or service",
        "detail-booking-approver": booking_mode == "Staff approval",
        "detail-booking-decline": booking_mode == "Staff approval" and bool(
            answers.get("serviceApprover") and not _UNCERTAIN.search(answers["serviceApprover"])
        ),
        "detail-booking-availability": booking_mode == "Automatic confirmation",
        "detail-approval-mode": "Review and approve" in features,
        "detail-approval-owner": approval_mode in {"One approver", "Two sequential approvers"},
        "detail-approval-second": approval_mode == "Two sequential approvers" and bool(
            answers.get("approvalOwner") and not _UNCERTAIN.search(answers["approvalOwner"])
        ),
        "detail-approval-condition": approval_mode == "Automatic by rule",
    }
    for field, detail in DETAILS.items():
        if field == "detail-event-waitlist" and "eventCapacity" in answers and answers["eventCapacity"] != "Open a waitlist":
            continue
        if field == "detail-access-roles" and any(item.field_id.startswith("workflow-access-") for item in findings):
            continue
        if field in explicit or not (
            active.get(field) or any(feature in features for feature in detail.features)
            or _quote(sections, detail.trigger)
        ):
            continue
        evidence = _quote(sections, detail.answer)
        additions.append(_decision(field, detail.label, evidence))

    return [*findings, *additions]
