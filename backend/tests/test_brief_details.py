import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.providers.mock import MockStructuredBriefProvider


@pytest.fixture
def client():
    return TestClient(create_app(provider=MockStructuredBriefProvider()))


def generate(client, source, guided=None):
    payload = {"request_text": source}
    if guided:
        payload["guided_answers"] = {"version": 1, "answers": guided}
    response = client.post("/api/v1/briefs/generate", json=payload)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["original_request"] == source
    for finding in result["findings"]:
        for evidence in finding["evidence"]:
            if evidence["kind"] == "source_quote":
                assert source[evidence["start"]:evidence["end"]] == evidence["quote"]
    return result


@pytest.mark.parametrize(("source", "top", "resolved"), [
    ("Build a store. Customers browse products and add to cart.", "q-detail-checkout", ()),
    ("Build an app to manage students and attendance.", "q-detail-attendance", ()),
    ("Build a website. Customers can book appointments online.", "q-detail-booking-confirmation", ()),
    ("Build a website. Staff must approve each service booking.", "q-detail-booking-approver", ("q-detail-booking-confirmation",)),
    ("Build an app with role-based access.", "q-detail-access-roles", ()),
    ("Build a learning site with courses and progress tracking.", "q-detail-course-completion", ()),
    ("Build a website with multilingual navigation.", "q-detail-languages", ()),
    ("Build a website to sell event tickets.", "q-detail-event-capacity", ()),
    ("Build a site with course enrolment.", "q-detail-course-access", ()),
    ("We want a website to publish articles.", "q-detail-article-approval", ()),
    ("Visitors should be able to submit a listing.", "q-detail-directory-review", ()),
    ("Build a site to accept donations.", "q-detail-donation-frequency", ()),
    ("Build a website. Budget is 8000.", "q-budget", ()),
    ("Build a store. Online payments only; cash payments only. Customers add to cart.", "q-workflow-payment", ()),
])
def test_next_question_targets_the_ranked_open_decision(client, source, top, resolved):
    result = generate(client, source)
    questions = result["client_questions"]
    assert questions[0]["id"] == top
    assert not {item["id"] for item in questions}.intersection(resolved)
    if top == "q-budget":
        assert questions[0]["text"] == "What currency is that budget in?"


def test_capture_specific_technical_scope_without_reasking(client):
    source = (
        "🧵 Build a store where customers browse products and add to cart. "
        "Filter by size and price. Guest checkout. Ship orders within Delhi. "
        "The client supplies the logo and all images. Budget is 8,000 to 10,000 INR."
    )
    result = generate(client, source)
    fields = {field["id"]: field for field in result["editable_brief"]["fields"]}
    for field, fact in {
        "bf-detail-catalogue-filters": "Filter by size and price",
        "bf-detail-checkout": "Guest checkout",
        "bf-detail-fulfilment": "Ship orders within Delhi",
        "bf-content-assets": "client supplies the logo and all images",
        "bf-budget": "8,000 to 10,000 INR",
    }.items():
        assert fields[field]["status"] == "confirmed"
        assert fact in fields[field]["value"]
    ids = {question["id"] for question in result["client_questions"]}
    assert not ids.intersection({"q-detail-catalogue-filters", "q-detail-checkout", "q-detail-fulfilment", "q-content-assets", "q-budget"})
    assert next(item for item in result["client_questions"] if item["id"] == "q-responsibilities")["text"] == "Who will handle launch and ongoing maintenance?"


def test_answer_to_new_follow_up_populates_the_brief(client):
    guided = [
        {"question_id": "idea", "question": "What will the project do?", "answer": "Build a website with multilingual navigation."},
        {"question_id": "followup-detail-languages", "question": "Which languages must the interface support at launch?", "answer": "English and Hindi"},
    ]
    source = "\n\n".join(["Client discovery answers", *(f"{row['question']}\n{row['answer']}" for row in guided)])
    result = generate(client, source, guided)
    field = next(field for field in result["editable_brief"]["fields"] if field["id"] == "bf-detail-languages")
    assert field["value"] == "English and Hindi"
    assert field["status"] == "confirmed"
    assert not any(question["id"] == "q-detail-languages" for question in result["client_questions"])


def test_optional_scope_and_rejected_budget_are_not_confirmed(client):
    source = "Build a website. Maybe add multilingual navigation. The budget is not 5000 INR."
    result = generate(client, source)
    assert not any(item["field_id"] == "detail-languages" for item in result["findings"])
    assert not any(item["field_id"] == "budget" and item["category"] == "confirmed" for item in result["findings"])
    assert not any(item["category"] == "confirmed" and "multilingual" in item["description"].lower() for item in result["findings"])


def test_weather_request_promotes_open_decisions_and_retains_stated_requirements(client):
    result = generate(client, "☀️ Weather app for Delhi with a 7-day forecast. Use Open-Meteo. No weather alerts.")
    questions = [q["id"] for q in result["client_questions"]]
    assert questions[0] == "q-detail-weather-location"
    assert "q-detail-weather-refresh" in questions
    assert not set(questions).intersection({
        "q-detail-weather-coverage", "q-detail-weather-horizon", "q-detail-weather-provider",
        "q-detail-weather-alert-rule", "q-detail-weather-alert-channel", "q-detail-weather-location-fallback",
    })
    fields = {f["id"]: f for f in result["editable_brief"]["fields"]}
    for field, value in {"coverage": "Delhi", "horizon": "7-day forecast", "provider": "Open-Meteo"}.items():
        brief_field = fields[f"bf-detail-weather-{field}"]
        assert brief_field["status"] == "confirmed"
        assert value in brief_field["value"]


def test_weather_fallback_follows_the_explicit_location_choice(client):
    guided = [
        {"question_id": "idea", "question": "What should this project help people do?", "answer": "Build a weather app."},
        {"question_id": "weatherLocation", "question": "How should users choose a location?", "answer": "Use device location"},
        {"question_id": "weatherProvider", "question": "Where should the weather data come from?", "answer": "Use an existing provider"},
    ]

    def submit():
        source = "\n\n".join(["Client discovery answers", *(f"{row['question']}\n{row['answer']}" for row in guided)])
        return generate(client, source, guided)

    result = submit()
    assert result["client_questions"][0]["id"] == "q-detail-weather-location-fallback"
    assert any(q["id"] == "q-detail-weather-provider" for q in result["client_questions"])
    guided[1]["answer"] = "Search by city or postcode"
    result = submit()
    assert not any(q["id"] == "q-detail-weather-location-fallback" for q in result["client_questions"])
    assert not any(q["id"] == "q-detail-weather-location" for q in result["client_questions"])


def test_event_capacity_is_open_until_client_answers_and_is_not_asked_again(client):
    guided = [
        {"question_id": "project", "question": "What are you planning?", "answer": "Events and ticketing"},
        {"question_id": "idea", "question": "What should this project help people do?", "answer": "Sell event tickets"},
        {"question_id": "features", "question": "What should people be able to do?", "answer": "Event tickets"},
        {"question_id": "eventCapacity", "question": "What happens when the event fills up?", "answer": "To be confirmed"},
    ]

    def submit():
        source = "\n\n".join(["Client discovery answers", *(f"{row['question']}\n{row['answer']}" for row in guided)])
        return generate(client, source, guided)

    pending = submit()
    assert any(question["id"] == "q-detail-event-capacity" for question in pending["client_questions"])
    guided[-1]["answer"] = "Open a waitlist\nClient detail: Capacity is 120 per show."
    recorded = submit()
    fields = {field["id"]: field for field in recorded["editable_brief"]["fields"]}
    assert fields["bf-detail-event-capacity"]["status"] == "confirmed"
    assert fields["bf-detail-event-capacity"]["value"] == guided[-1]["answer"]
    assert fields["bf-detail-project-goal"]["value"] == "Sell event tickets"
    assert not any(question["id"] == "q-detail-event-capacity" for question in recorded["client_questions"])
    assert any(question["id"] == "q-detail-event-waitlist" for question in recorded["client_questions"])

    guided[1]["answer"] = "Sell event tickets and open a waitlist."
    guided[-1]["answer"] = "Close registration"
    closed = submit()
    assert not any(question["id"] == "q-detail-event-waitlist" for question in closed["client_questions"])
