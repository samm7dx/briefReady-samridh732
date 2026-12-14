import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WebsiteIntake } from "@/components/WebsiteIntake";
import { discoverySubmission, questionsFor, workflowShortlist } from "@/lib/discovery";

it("automatically inserts a technical follow-up with the stakeholder's wording", async () => {
  const onGenerate = vi.fn();
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const request = JSON.parse(String(init?.body));
    return Response.json({
      contract_version: "1.0.0", original_request: request.request_text,
      findings: [{ id: "f-technical-file-formats", evidence: [{ kind: "source_quote", quote: "upload assignments" }] }],
      editable_brief: {}, deliverables: [], review_items: [],
      client_questions: [{
        id: "q-technical-file-formats", text: "What file types should uploads accept?",
        priority_reason: "Defines which file formats pass validation.",
        linked_finding_ids: ["f-technical-file-formats"],
      }],
    });
  });
  try {
    render(<WebsiteIntake disabled={false} onAdd={vi.fn()} onGenerate={onGenerate} />);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    click("Business owner"); click("Continue"); click("Custom application"); click("Continue");
    fireEvent.change(screen.getByRole("textbox", { name: "What should this project help people do?" }), {
      target: { value: "Learners upload assignments." },
    });
    click("Continue");
    expect(screen.queryByRole("button", { name: "Submit requests" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "What should people be able to do?" }), {
      target: { value: "Learners submit their completed homework." },
    });
    click("Continue");
    const answer = await screen.findByRole("textbox", { name: "What file types should uploads accept?" });
    expect(screen.getByText("upload assignments", { selector: "q" })).toBeVisible();
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/technical-discovery$/);
    fireEvent.change(answer, { target: { value: "PDF only" } });
    fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    click("Generate briefs");
    expect(onGenerate.mock.calls[0][1].answers).toContainEqual(expect.objectContaining({
      question_id: "followup-technical-file-formats", answer: "PDF only",
    }));
  } finally {
    fetchMock.mockRestore();
  }
});

it("uses a weather request to ask what is still open and follows location choices", () => {
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner"); click("Continue"); click("Custom application"); click("Continue");
  fireEvent.change(screen.getByRole("textbox", { name: "What should this project help people do?" }), {
    target: { value: "Weather app for Delhi with a 7-day forecast. Use Open-Meteo. No weather alerts." },
  });
  click("Continue");
  expect(screen.getByRole("button", { name: /Forecasts/ })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Submit requests" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Forecasts/ }));
  click("Continue"); click("Use device location"); click("Continue");
  expect(screen.getByRole("heading", { name: "What should happen if location access is denied?" })).toBeVisible();
  click("Offer a city search"); click("Back");
  click("Search by city or postcode"); click("Continue");
  expect(screen.getByRole("heading", { name: "How often should the app refresh weather data?" })).toBeVisible();
});

it("only includes forecast and alert questions when their features apply", () => {
  const base = { project: ["Custom application"], idea: ["Build a weather app. No weather alerts."] };
  expect(questionsFor(base).some(q => q.id === "weatherAlertRule" || q.id === "weatherHorizon")).toBe(false);
  const chosen = { ...base, idea: ["Build a weather app."], features: ["Forecasts", "Weather alerts"] };
  expect(questionsFor(chosen).map(q => q.id)).toEqual(expect.arrayContaining(["weatherHorizon", "weatherAlertRule", "weatherAlertChannel"]));
  const undecided = { ...base, idea: ["Build a weather app. Should we use Open-Meteo?"] };
  expect(questionsFor(undecided).some(q => q.id === "weatherProvider")).toBe(true);
  const answeredEarlier = { ...base, weatherCoverage: ["One city or region"], "weatherCoverage:notes": ["Delhi. Use Open-Meteo."] };
  expect(questionsFor(answeredEarlier).some(q => q.id === "weatherProvider")).toBe(false);
});

it("opens the project notebook from its disclosure control", () => {
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} />);
  const summary = screen.getByText("Project notebook").closest("summary")!;
  const notebook = summary.closest("details");
  expect(notebook).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(notebook).toHaveAttribute("open");
  expect(screen.getByRole("group", { name: "Note categories" })).toBeVisible();
  fireEvent.click(summary);
  expect(notebook).not.toHaveAttribute("open");
});

it("drops the waitlist decision from the submitted brief when registration closes instead", () => {
  const answers = {
    project: ["Events and ticketing"], features: ["Event registration"],
    eventCapacity: ["Open a waitlist"], eventWaitlist: ["Offer spots in join order"],
  };
  expect(questionsFor(answers).some(question => question.id === "eventWaitlist")).toBe(true);
  const updated = { ...answers, eventCapacity: ["Close registration"] };
  expect(discoverySubmission(updated, questionsFor(updated)).request_text).not.toContain("join order");
});

it.each([
  ["Events and ticketing", "Sell event tickets", "Event tickets", "eventCapacity"],
  ["Education and courses", "Let learners enrol", "Course enrolment", "courseAccess"],
  ["Blog, news or publication", "Publish articles", "Publish articles", "articleApproval"],
  ["Directory or listings", "Let people submit listings", "Listing submissions", "directoryReview"],
  ["Nonprofit or fundraising", "Collect donations", "Accept donations", "donationFrequency"],
])("asks a relevant launch decision for %s", (project, idea, feature, decision) => {
  const answers = { project: [project], idea: [idea], features: [feature], [decision]: ["A concrete answer"] };
  const questions = questionsFor(answers);
  expect(questions.find(question => question.id === "features")?.recommended).toContain(feature);
  expect(questions.find(question => question.id === "features")?.options).not.toContain("Seat management");
  const selected = questions.find(question => question.id === decision);
  expect(selected?.options?.length).toBeGreaterThan(1);
  expect(discoverySubmission(answers, questions).guided_answers.answers).toContainEqual({
    question_id: decision, question: selected?.title, answer: "A concrete answer",
  });
  expect(questionsFor({ ...answers, features: [] }).some(question => question.id === decision)).toBe(false);
});

it("builds a reservation test from selected rules and clears approval when a rule changes", () => {
  const onGenerate = vi.fn();
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} onGenerate={onGenerate} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner"); click("Continue");
  click("Online store"); click("Continue");
  fireEvent.change(screen.getByRole("textbox", { name: "What should this project help people do?" }), { target: { value: "Shoppers can browse thrifted jackets and reserve one." } });
  click("Continue");
  expect(screen.getByRole("button", { name: "Bookings" })).toHaveAttribute("aria-pressed", "false");
  click("Bookings"); click("Continue");
  click("Hold before paying"); click("Continue");
  click("30 minutes"); click("Continue");
  click("Show it as reserved"); click("Continue");
  expect(screen.getByText(/After 30 minutes without purchase/)).toBeVisible();
  click("Approve this test");
  click("Back"); click("Back");
  click("15 minutes"); click("Continue"); click("Continue");
  expect(screen.getByRole("button", { name: "Approve this test" })).toHaveAttribute("aria-pressed", "false");
  click("Approve this test");
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  expect(onGenerate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  click("Generate briefs");
  const [source, guided] = onGenerate.mock.calls[0];
  expect(source).toContain("After 15 minutes without purchase");
  expect(source).not.toContain("30 minutes");
  expect(guided.answers).toContainEqual(expect.objectContaining({ question_id: "reservationTest", answer: expect.stringContaining("After 15 minutes") }));
});

it("uses the selected category to offer editable goal suggestions", () => {
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  expect(screen.queryByRole("button", { name: /library management/i })).toBeNull();
  click("Business website");
  click("Continue");
  expect(screen.queryByRole("button", { name: "Let customers order online" })).toBeNull();
  click("Get more enquiries");
  const idea = screen.getByRole("textbox", { name: "What should this project help people do?" });
  expect(idea).toHaveValue("Get more enquiries");
  fireEvent.change(idea, { target: { value: "Get more enquiries for my catering business" } });
  expect(idea).toHaveValue("Get more enquiries for my catering business");
});

it("ranks the next service decision and removes staff answers after switching to automatic confirmation", () => {
  const onGenerate = vi.fn();
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} onGenerate={onGenerate} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner"); click("Continue");
  click("Business website"); click("Continue");
  fireEvent.change(screen.getByRole("textbox", { name: "What should this project help people do?" }), { target: { value: "Customers should book a haircut." } });
  click("Continue"); click("Bookings"); click("Continue");
  click("Appointment or service"); click("Continue");
  click("Staff approval"); click("Continue");
  expect(screen.queryByText("What happens if staff decline a booking?")).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Who approves service bookings?" }), { target: { value: "Salon manager" } });
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  const shortlist = () => within(screen.getByRole("region", { name: "Next workflow decisions" }));
  expect(shortlist().getByRole("button", { name: "What happens if staff decline a booking?" })).toBeVisible();
  expect(shortlist().queryByText("Who approves service bookings?")).toBeNull();
  const recorded = screen.getByText("How should a service booking be confirmed?", { selector: "dt" });
  fireEvent.click(within(recorded.parentElement!).getByRole("button", { name: "Change answer" }));
  click("Automatic confirmation");
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  expect(shortlist().getByRole("button", { name: "Which slots can be confirmed automatically?" })).toBeVisible();
  expect(shortlist().queryByText("What happens if staff decline a booking?")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  click("Generate briefs");
  expect(onGenerate.mock.calls[0][0]).toContain("Automatic confirmation");
  expect(onGenerate.mock.calls[0][0]).not.toContain("Salon manager");
});

it("waits for the first custom approver before asking for the second and excludes stale branches", () => {
  const shortlist = (answers: Record<string, string[]>) => workflowShortlist(questionsFor(answers), answers).map(q => q.id);
  const base = { project: ["Custom application"], features: ["Review and approve"], approval: ["Two sequential approvers"] };
  expect(shortlist(base)).toEqual(["approvalOwner"]);
  expect(shortlist({ ...base, approvalOwner: ["Team manager"] })).toEqual(["approvalSecond"]);
  expect(shortlist({ ...base, approval: ["Automatic by rule"], approvalOwner: ["Team manager"], approvalSecond: ["Finance lead"] })).toEqual(["approvalCondition"]);
});

it("opens the highest-ranked follow-up before a lower-ranked question already in the interview", async () => {
  const onGenerate = vi.fn();
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const request = JSON.parse(init?.body as string);
    return Response.json({
      contract_version: "1.0.0", original_request: request.request_text, findings: [],
      editable_brief: {}, deliverables: [], review_items: [],
      client_questions: [
        { id: "q-detail-languages", text: "Which languages must the interface support at launch?", priority_reason: "Sets the translation scope." },
        { id: "q-dates", text: "When do you need it?", priority_reason: "Defines the timeline." },
      ],
    });
  });
  try {
    render(<WebsiteIntake disabled={false} onAdd={vi.fn()} onGenerate={onGenerate} />);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    click("Business owner"); click("Continue");
    click("Business website"); click("Continue");
    fireEvent.change(screen.getByRole("textbox", { name: "What should this project help people do?" }), { target: { value: "Build multilingual navigation." } });
    fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
    click("Check for gaps");
    const answer = await screen.findByRole("textbox", { name: "Which languages must the interface support at launch?" });
    fireEvent.change(answer, { target: { value: "English and Hindi" } });
    fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    click("Generate briefs");
    expect(onGenerate.mock.calls[0][1].answers).toContainEqual(expect.objectContaining({
      question_id: "followup-detail-languages", answer: "English and Hindi",
    }));
  } finally {
    fetchMock.mockRestore();
  }
});

it("gives a custom app at least ten discovery questions and branches on access and integration decisions", () => {
  const answers = { project: ["Custom application"], idea: ["Coordinate maintenance requests"], features: ["Review and approve"] };
  const base = questionsFor(answers);
  expect(base.slice(base.findIndex(question => question.id === "features") + 1).length).toBeGreaterThanOrEqual(10);
  expect(base.some(question => question.id === "approval")).toBe(true);
  expect(base.some(question => question.id === "roleRules")).toBe(false);
  const withDetails = questionsFor({ ...answers, permissions: ["Different roles get different access"], integrations: ["Keep data in sync"] });
  const ids = withDetails.map(question => question.id);
  expect(ids[ids.indexOf("permissions") + 1]).toBe("roleRules");
  expect(ids[ids.indexOf("integrations") + 1]).toBe("integrationDetails");
});

it("asks what a business offers before suggesting features when its goal is generic", () => {
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Business website");
  click("Continue");
  click("Get more enquiries");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox", { name: "What do you offer?" }), { target: { value: "Thrifted jackets sourced outside India" } });
  click("Continue");
  click("Bookings");
  click("Continue");
  expect(screen.getByRole("button", { name: "Hold before paying" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Appointment or service" })).toBeNull();
});

it("asks payment channels before gateways and excludes stale dependent answers", () => {
  const onAdd = vi.fn();
  render(<WebsiteIntake disabled={false} onAdd={onAdd} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Internal tools and operations");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A library with reading rooms" } });
  click("Continue");
  click("Memberships");
  click("Continue");
  click("Decide later");
  click("View plans and contact staff");
  click("Continue");
  click("Online");
  click("Continue");
  click("Razorpay");
  click("Back");
  click("Cash");
  click("Continue");
  expect(screen.queryByText("Do you have a payment gateway preference?")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  expect(screen.queryByText("Razorpay")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  click("Add confirmed answers to request");
  expect(onAdd).toHaveBeenCalledWith(expect.stringContaining("Cash"));
  expect(onAdd.mock.calls[0][0]).not.toContain("Razorpay");
});

it("uses a jacket-thrifting description to suggest retail features and follow-ups", () => {
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Custom application");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A website for browsing my thrifted jackets" } });
  click("Continue");
  for (const name of ["Browse catalogue", "Product details", "Shopping cart", "Delivery or pickup", "Payments", "Bookings"]) {
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  }
  for (const name of ["Seat management", "Attendance", "Memberships", "Reports"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  click("Search and filters");
  click("Continue");
  expect(screen.getByRole("textbox", { name: "How should shoppers narrow their search?" })).toBeInTheDocument();
});

it("rebuilds the feature path and removes old answers when the description changes", () => {
  const onAdd = vi.fn();
  render(<WebsiteIntake disabled={false} onAdd={onAdd} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Custom application");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A library with reading rooms" } });
  click("Continue");
  click("Seat management");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "120 seats" } });
  click("Back");
  click("Back");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Browse thrifted jackets" } });
  click("Continue");
  expect(screen.queryByRole("button", { name: "Seat management" })).toBeNull();
  click("Payments");
  click("Continue");
  click("Cash");
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  fireEvent.click(screen.getByRole("checkbox"));
  click("Add confirmed answers to request");
  expect(onAdd.mock.calls[0][0]).toContain("Browse thrifted jackets");
  expect(onAdd.mock.calls[0][0]).not.toMatch(/120 seats|Seat management|reading rooms/);
});
