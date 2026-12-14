import type { GuidedAnswers } from "./types";
import { isWeatherProject, recommendedWeatherFeatures, weatherFeatures, weatherQuestions } from "./weatherDiscovery";

export type Question = { id: string; title: string; options?: string[]; suggestions?: readonly string[]; recommended?: readonly string[]; multiple?: boolean; hint: string; sourceQuote?: string; workflow?: "service-booking" | "custom-approval" };
export type Answers = Record<string, string[]>;

const HOLD_BEFORE_PAYMENT = "Hold before paying";
const RESERVE_AFTER_DEPOSIT = "Reserve after a deposit";
const STAFF_CONFIRMATION = "Request a hold for staff to confirm";
const lockdownChoices = ["Show it as reserved", "Hide it while reserved"];
export const reservationInputs = ["bookings", "holdDuration", "holdVisibility", "depositRule"];

type WorkflowStep = Omit<Question, "workflow"> & { after?: string; when?: { id: string; oneOf: string[] } };

const bookingSteps: WorkflowStep[] = [
  { id: "serviceConfirmation", title: "How should a service booking be confirmed?", hint: "This decides what customers see after requesting a slot.", options: ["Staff approval", "Automatic confirmation"] },
  { id: "serviceApprover", title: "Who approves service bookings?", hint: "Give the staff role or team responsible for the booking.", after: "serviceConfirmation", when: { id: "serviceConfirmation", oneOf: ["Staff approval"] } },
  { id: "serviceDecline", title: "What happens if staff decline a booking?", hint: "For example, offer another slot or notify the customer.", after: "serviceApprover" },
  { id: "serviceAvailability", title: "Which slots can be confirmed automatically?", hint: "Describe operating hours, lead time, or how availability is checked.", after: "serviceConfirmation", when: { id: "serviceConfirmation", oneOf: ["Automatic confirmation"] } },
];

const approvalSteps: WorkflowStep[] = [
  { id: "approval", title: "How should requests be approved?", hint: "Choose the approval path for the first release.", options: ["One approver", "Two sequential approvers", "Automatic by rule"] },
  { id: "approvalOwner", title: "Who reviews the request first?", hint: "Give the role with permission to make the first decision.", after: "approval", when: { id: "approval", oneOf: ["One approver", "Two sequential approvers"] } },
  { id: "approvalSecond", title: "Who makes the second approval?", hint: "This person reviews only after the first approver accepts.", after: "approvalOwner", when: { id: "approval", oneOf: ["Two sequential approvers"] } },
  { id: "approvalCondition", title: "What rule approves a request automatically?", hint: "For example, approve purchases below a named limit.", after: "approval", when: { id: "approval", oneOf: ["Automatic by rule"] } },
];

function workflowQuestions(steps: WorkflowStep[], workflow: Question["workflow"], answers: Answers): Question[] {
  const active = new Set<string>();
  const questions: Question[] = [];
  for (const { after, when, ...question } of steps) {
    if (after && (!active.has(after) || answerStatus(answers[after]) !== "recorded")) continue;
    if (when && !when.oneOf.includes(answers[when.id]?.[0])) continue;
    active.add(question.id);
    questions.push({ ...question, workflow });
  }
  return questions;
}

export function workflowShortlist(questions: Question[], answers: Answers) {
  return questions.filter(question => question.workflow &&
    answerStatus([...(answers[question.id] ?? []), ...(answers[`${question.id}:notes`] ?? [])]) !== "recorded").slice(0, 3);
}

export function reservationTest(answers: Answers): string | undefined {
  const mode = answers.bookings?.[0];
  const duration = answers.holdDuration?.[0];
  const visibility = answers.holdVisibility?.[0];
  if (!lockdownChoices.some(option => option === visibility)) return;
  const during = visibility === lockdownChoices[0] ? "other shoppers see the item as reserved and cannot reserve it" : "the item is hidden from other shoppers";
  if (mode === RESERVE_AFTER_DEPOSIT && answerStatus(answers.depositRule) === "recorded") {
    return `A shopper with an unpaid deposit has no reservation. Once their deposit is received, ${during}.`;
  }
  if (mode !== HOLD_BEFORE_PAYMENT && mode !== STAFF_CONFIRMATION) return;
  const starts = mode === STAFF_CONFIRMATION ? "Once staff confirms a hold" : "Once a shopper reserves an item";
  if (duration === "When staff releases it") return `${starts}, ${during}. The item becomes available again when staff releases the hold.`;
  if (duration !== "15 minutes" && duration !== "30 minutes" && duration !== "24 hours") return;
  return `${starts}, ${during}. After ${duration} without purchase, the item becomes available again.`;
}

type CategoryDecision = Question & {
  forFeatures: string[];
  when?: { id: string; answer: string };
};
type WebsiteCategory = {
  goals: string[];
  features: string[];
  pages: string[];
  checks: string[];
  decisions: CategoryDecision[];
};

const websiteCategories = {
  "Events and ticketing": {
    goals: ["Share event information", "Let attendees register", "Sell event tickets"],
    features: ["Event pages", "Event registration", "Event tickets"],
    pages: ["Event schedule and venue", "Registration or ticket page", "Attendee confirmation"],
    checks: ["Find an event and its location", "Receive a registration confirmation", "Handle a sold-out event"],
    decisions: [
      { forFeatures: ["Event pages"], id: "eventFormat", title: "Where will people attend the event?", hint: "Add the venue, meeting link provider, or time zone if known.", options: ["At a venue", "Online", "Both"] },
      { forFeatures: ["Event registration", "Event tickets"], id: "eventCapacity", title: "What happens when the event fills up?", hint: "Add capacity per event or ticket type if you know it.", options: ["Close registration", "Open a waitlist", "No attendance limit"] },
      { forFeatures: ["Event registration", "Event tickets"], id: "eventWaitlist", title: "How should waitlisted attendees get an open spot?", hint: "If attendees get a timed offer, add how long they have to accept.", options: ["Offer spots in join order", "Staff chooses who to invite"], when: { id: "eventCapacity", answer: "Open a waitlist" } },
      { forFeatures: ["Event tickets"], id: "eventTicketTypes", title: "What tickets can attendees get?", hint: "Add prices, sales deadlines or refund rules if decided.", options: ["One free ticket type", "One paid ticket type", "Multiple ticket types"] },
    ],
  },
  "Education and courses": {
    goals: ["Share learning materials", "Let learners enrol", "Track learner progress"],
    features: ["Course catalogue", "Course enrolment", "Course progress"],
    pages: ["Course listings and lesson pages", "Enrolment page", "Learner progress page"],
    checks: ["Find and open a lesson", "Enrol with the correct access", "Meet the course completion rule"],
    decisions: [
      { forFeatures: ["Course enrolment"], id: "courseAccess", title: "How should learners get access?", hint: "Name any groups, invitations or payments that control access.", options: ["Anyone can enrol", "Invite or approval required", "Enrol after payment"] },
      { forFeatures: ["Course progress"], id: "courseCompletion", title: "What should count as completing a lesson or course?", hint: "Add a pass score or specify which activities are required.", options: ["Finish required lessons", "Pass an assessment", "Instructor marks completion"] },
    ],
  },
  "Blog, news or publication": {
    goals: ["Publish articles", "Help readers find articles", "Build an email readership"],
    features: ["Publish articles", "Article search and categories", "Newsletter sign-up"],
    pages: ["Article index and article pages", "Topic or category pages", "Newsletter sign-up"],
    checks: ["Publish a draft with the right approval", "Find an article by topic", "Subscribe to the newsletter"],
    decisions: [
      { forFeatures: ["Publish articles"], id: "articleApproval", title: "Who can publish an article?", hint: "Add any review or scheduling rules for drafts.", options: ["Authors publish directly", "An editor approves drafts", "Only the site owner publishes"] },
      { forFeatures: ["Article search and categories"], id: "articleTopics", title: "How should readers find articles?", hint: "Name important topics, tags or sections.", options: ["Categories", "Tags", "Keyword search"], multiple: true },
      { forFeatures: ["Newsletter sign-up"], id: "newsletterDelivery", title: "Where should newsletter sign-ups go?", hint: "Name the mailing tool or person who manages the list.", options: ["Existing mailing tool", "A new mailing list", "Notify the team"] },
    ],
  },
  "Directory or listings": {
    goals: ["Help visitors find listings", "Let people submit listings", "Connect visitors with listing owners"],
    features: ["Listing search", "Listing submissions", "Contact listing owners"],
    pages: ["Search results and listing pages", "Submit a listing", "Listing owner contact"],
    checks: ["Find a listing with the right filters", "Publish an approved listing", "Contact a listing owner"],
    decisions: [
      { forFeatures: ["Listing search"], id: "directoryFilters", title: "How should visitors narrow the listings?", hint: "Name the key fields a visitor uses to compare listings.", options: ["Location or service area", "Category", "Hours or availability"], multiple: true },
      { forFeatures: ["Listing submissions"], id: "directoryReview", title: "How should a submitted listing go live?", hint: "Say who checks submissions and how owners can update them.", options: ["Staff reviews submissions", "Verified owners publish", "Publish submissions immediately"] },
    ],
  },
  "Nonprofit or fundraising": {
    goals: ["Explain our cause", "Collect donations", "Recruit volunteers"],
    features: ["Campaign pages", "Accept donations", "Volunteer sign-up"],
    pages: ["Cause and campaign pages", "Donation page", "Volunteer sign-up"],
    checks: ["Find a campaign and its goal", "Complete a test donation and see confirmation", "Send a volunteer application"],
    decisions: [
      { forFeatures: ["Accept donations"], id: "donationFrequency", title: "How often can supporters donate?", hint: "Add any suggested amounts or campaign restrictions.", options: ["One-time only", "Recurring only", "One-time and recurring"] },
      { forFeatures: ["Accept donations"], id: "donationReceipt", title: "How should donors receive confirmation?", hint: "State who issues a receipt if one is required.", options: ["Email a receipt", "Show confirmation on the site", "Send an email and show confirmation"] },
      { forFeatures: ["Volunteer sign-up"], id: "volunteerReview", title: "What happens after someone signs up to volunteer?", hint: "Name the person who responds or explain how volunteers pick a shift.", options: ["A coordinator reviews it", "Send next steps automatically", "Let volunteers choose a shift"] },
    ],
  },
} satisfies Record<string, WebsiteCategory>;

function websiteCategory(name?: string): WebsiteCategory | undefined {
  return Object.hasOwn(websiteCategories, name ?? "")
    ? websiteCategories[name as keyof typeof websiteCategories]
    : undefined;
}

const projectGoals: Record<string, readonly string[]> = {
  "Business website": ["Explain what we offer", "Get more enquiries", "Let customers book a service"],
  "Online store": ["Help shoppers find the right product", "Let customers order online", "Offer pickup or delivery"],
  "Portfolio": ["Show examples of my work", "Help people contact me", "Share my experience and services"],
  "Internal tools and operations": ["Replace a manual process", "Track work in one place", "Manage requests and approvals"],
  "Community or member platform": ["Help people join", "Share information with members", "Let members book activities"],
  ...Object.fromEntries(Object.entries(websiteCategories).map(([label, category]) => [label, category.goals])),
  "Custom application": ["Make a difficult task easier", "Connect people who need to work together", "Help people track something over time"],
} satisfies Record<string, readonly string[]>;

export function featureOptions(answers: Record<string, string[]>): string[] {
  const idea = [...(answers.idea ?? []), ...(answers.offer ?? []), ...(answers.catalogue ?? [])].join(" ").toLowerCase();
  const project = answers.project?.[0];
  if (isWeatherProject(answers)) return weatherFeatures;
  const profile = websiteCategory(project);
  if (profile) return [...profile.features, "Something else"];
  const retail = /\b(thrift\w*|jacket\w*|clothes|clothing|shoppers|shop|sell|ecommerce|e-commerce|online store|order online|pickup or delivery)\b/.test(idea);
  const library = /\b(library|libraries|reading room)\b|लाइब्रेरी|पुस्तकालय/.test(idea);
  if (retail || /जैकेट|कपड़े|दुकान|बेचना/.test(idea) || (!library && project === "Online store")) {
    return ["Browse catalogue", "Search and filters", "Product details", "Shopping cart", "Payments", "Delivery or pickup", "Bookings", "Product customisation", "Something else"];
  }
  if (library) {
    return ["Seat management", "Attendance", "Memberships", "Payments", "Showcase", "Browse catalogue", "Bookings", "Reports", "Something else"];
  }
  if (project === "Portfolio") return ["Showcase", "Contact enquiries", "Bookings", "Something else"];
  if (project === "Custom application" || project === "Internal tools and operations") {
    if (project === "Custom application" && !/\b(requests?|approv\w*|workflow|operations|records|manual process|track progress)\b/.test(idea)) {
      return [];
    }
    return ["Submit requests", "Review and approve", "Track progress", "Manage records", "Send reminders", "Reports", "Something else"];
  }
  if (project === "Community or member platform") return ["Memberships", "Bookings", "Showcase", "Contact enquiries", "Something else"];
  return ["Showcase", "Browse catalogue", "Contact enquiries", "Bookings", "Payments", "Something else"];
}

const customQuestions: Question[] = [
  { id: "current", title: "How do people do this today?", hint: "Think of the last time someone did it. What did they use?", options: ["Paper or spreadsheets", "Messages or email", "An existing app", "This is a new process"] },
  { id: "users", title: "Who will use the app?", hint: "Pick who needs access. Add any roles or groups that need a different experience.", options: ["Just me", "My team", "Customers or members", "Partner organisations"], multiple: true },
  { id: "trigger", title: "What starts the process?", hint: "For example, a person sends a request, adds a record, or reaches a deadline.", options: ["Someone starts it manually", "A request arrives", "A scheduled date or reminder", "A change in another tool"] },
  { id: "workflow", title: "What happens after that?", hint: "Walk through one example from start to finish. A few short bullets are enough." },
  { id: "permissions", title: "Who should be able to see or change things?", hint: "Think about who submits, who reviews, and who manages the app.", options: ["Everyone has the same access", "People see only their own work", "Different roles get different access"] },
  { id: "records", title: "What information should the app remember?", hint: "Name the kinds of records or files. Use examples rather than real personal data.", options: ["Requests and their status", "People or organisations", "Documents or photos", "Dates and activity history"], multiple: true },
  { id: "exceptions", title: "What should happen if something goes wrong?", hint: "Think about incomplete requests, duplicates, failed actions, or someone needing to undo a change." },
  { id: "integrations", title: "Does the app need to work with tools you already use?", hint: "Name the tools and what needs to move between them.", options: ["No connections needed", "Import existing records", "Send updates to another tool", "Keep data in sync"] },
  { id: "priority", title: "What must work on day one?", hint: "Name the essentials and anything that can wait until later." },
  { id: "success", title: "How will you know the first version is ready?", hint: "Describe one task someone should be able to finish successfully, and what result they should see." },
];

export function questionsFor(answers: Record<string,string[]>): Question[] {
  const selected = answers.features ?? [];
  const category = answers.project?.[0];
  const profile = websiteCategory(category);
  const weather = isWeatherProject(answers);
  const idea = answers.idea?.[0]?.trim() ?? "";
  const needsOffer = !weather && ["Business website", "Online store"].includes(category ?? "") &&
    !!idea && idea.split("\n").every(line => category && projectGoals[category].some(goal => goal === line.trim()));
  const questions: Question[] = [
    { id: "role", title: "How do you work with technology?", options: ["Business owner", "Student / CSE engineer", "Developer / technical team", "Operations / production team"], hint: "Pick what feels closest to you." },
    { id: "project", title: "What are you planning?", options: Object.keys(projectGoals), hint: "Choose the closest category. You can explain your idea in the next question." },
    { id: "idea", title: "What should this project help people do?", suggestions: category ? projectGoals[category] : undefined, hint: "Pick a starting point below or tell us in your own words. A sentence or two is enough." },
  ];
  if (needsOffer) {
    const store = category === "Online store";
    questions.push({
      id: "offer",
      title: store ? "What do you sell?" : "What do you offer?",
      hint: "Name an example so the next choices fit what you actually do.",
      suggestions: store ? ["Clothing or accessories", "Food or groceries", "Digital goods"] : ["Professional services", "Physical products", "Workshops or classes"],
    });
  }
  const featureChoices = featureOptions(answers);
  const intent = [idea, ...(answers.offer ?? [])].join(" ");
  const suggested = [
    ...(weather ? recommendedWeatherFeatures(answers) : []),
    /\b(brows\w*|catalogue|catalog)\b/i.test(intent) && "Browse catalogue",
    /\b(reserv\w*|book\w*)\b/i.test(intent) && "Bookings",
    /\b(pay\w*|deposit)\b/i.test(intent) && "Payments",
    /\b(customi[sz]\w*|personali[sz]\w*)\b/i.test(intent) && "Product customisation",
    /\b(enquir\w*|inquir\w*)\b/i.test(intent) && "Contact enquiries",
    /\b(register\w*|registration)\b/i.test(intent) && "Event registration",
    /\btickets?\b/i.test(intent) && "Event tickets",
    /\benrol\w*\b/i.test(intent) && "Course enrolment",
    /\bprogress\b/i.test(intent) && "Course progress",
    /\bpublish\w*\b/i.test(intent) && "Publish articles",
    /\b(newsletter|email readership)\b/i.test(intent) && "Newsletter sign-up",
    /\b(find|search)\b/i.test(intent) && "Listing search",
    /\bsubmit\w*\b/i.test(intent) && "Listing submissions",
    /\bdonat\w*\b/i.test(intent) && "Accept donations",
    /\bvolunteer\w*\b/i.test(intent) && "Volunteer sign-up",
  ].filter((choice): choice is string => typeof choice === "string" && featureChoices.includes(choice));
  questions.push({
    id: "features", title: "What should people be able to do?",
    options: featureChoices.length ? [...new Set([...suggested, ...featureChoices])] : undefined,
    recommended: suggested, multiple: featureChoices.length > 0,
    sourceQuote: featureChoices.length ? undefined : idea,
    hint: featureChoices.length
      ? "Choose what fits your idea. You can add anything we missed."
      : "Describe one or two actions people need to complete. Add any rules you already know.",
  });
  const add = (id:string,title:string,hint:string,options?:string[],multiple = false) => questions.push({id,title,hint,options,multiple});
  if (weather) {
    questions.push(...weatherQuestions(answers));
    if (selected.includes("Something else")) add("customFeature", "What other feature do you need?", "Describe what someone should be able to do and any rules you already know.");
    add("users", "Who is this for?", "Describe who uses the app and what decision the weather information helps them make.");
    add("success", "What should work before you approve it?", "Describe a launch check, such as finding a city and seeing its forecast or handling an unavailable feed.");
    return questions;
  }
  for (const { forFeatures, when, ...question } of profile?.decisions ?? []) {
    if (forFeatures.some(feature => selected.includes(feature)) && (!when || answers[when.id]?.[0] === when.answer)) {
      questions.push(question);
    }
  }
  if (selected.includes("Submit requests")) add("requests", "What should someone include in a request?", "Think about what the next person needs in order to act on it.");
  if (selected.includes("Review and approve")) questions.push(...workflowQuestions(approvalSteps, "custom-approval", answers));
  if (selected.includes("Track progress")) add("trackingStatus", "What progress updates should people see?", "For example, submitted, in progress, waiting on someone, or complete.");
  if (selected.includes("Manage records")) add("recordChanges", "What should people be able to do with saved records?", "Think about searching, editing, archiving or exporting them.");
  if (selected.includes("Send reminders")) add("reminders", "When should the app remind someone?", "Tell us who should hear about it, when, and how.");
  if (selected.includes("Search and filters")) add("filters","How should shoppers narrow their search?","For clothing, consider size, price, brand, colour and condition.");
  if (selected.includes("Product details")) add("productDetails", "What should each product page show?", "Choose the details customers need before they decide.", ["Photos and price", "Size or measurements", "Condition", "Available stock"], true);
  if (selected.includes("Product customisation")) add("customisation", "What can a customer customise?", "Add any limits or price changes.", ["Fabric or material", "Colour", "Size or fit", "Personalisation"], true);
  if (selected.includes("Shopping cart")) add("cart","How should shoppers place an order?","Choose the ordering flow you want.",["Add items to a cart and checkout","Enquire before buying","Reserve an item for staff confirmation"]);
  if (selected.includes("Delivery or pickup")) add("fulfilment","How will customers receive their orders?","This determines which address and delivery details the website needs.",["Delivery","Store pickup","Both"]);
  if (selected.includes("Contact enquiries")) add("contact","How should visitors contact you?","Choose the main contact action.",["Enquiry form","WhatsApp","Email or phone"]);
  if (selected.includes("Something else")) add("customFeature","What other feature do you need?","Describe what someone should be able to do and any rules you already know.");
  if(selected.includes("Seat management")) {
    add("seats","How many seats are available?","Enter a capacity, or leave it undecided.");
    add("floors","How is the space arranged?","For example, 60 seats across two floors, with a quiet room.");
    add("allocation","How should seats be assigned?","This determines the booking and availability rules.",["Fixed seat per member","Choose an available seat","Book by time slot"]);
  }
  if(selected.includes("Attendance")) {
    add("attendance","How should attendance be recorded?","Choose how a visit will be recorded.",["Staff marks attendance","Member scans a QR code","Card or biometric device","Member checks in online"]);
    add("attendanceRules","What should attendance track?","Choose what staff need to see.",["Arrival only","Arrival and departure","Attendance by session"]);
  }
  if(selected.includes("Memberships")) {
    add("plans","Which membership plans should appear?","Describe durations, prices and included access. Unspecified prices remain undecided.");
    add("membershipFlow","What can a visitor do with memberships?","This defines the member journey.",["View plans and contact staff","Choose a plan and register","Choose, register and renew"]);
  }
  if(selected.includes("Payments") || selected.includes("Memberships")) {
    add("payment","How will you collect payments?","Choose the payment channel before deciding on a gateway.",["Online","Cash","Both","No payments in this project"]);
    if(["Online","Both"].includes(answers.payment?.[0])) {
      add("gateway","Do you have a payment gateway preference?","The developer will verify availability and integration details.",["Razorpay","Cashfree","Existing provider","Developer to recommend"]);
    }
  }
  const context = [...(answers.idea ?? []), ...(answers.offer ?? []), ...(answers.catalogue ?? [])].join(" ");
  const productContext = /thrift|jacket|clothing|physical products|shoppers|catalogue|online store/i.test(context) || category === "Online store";
  if (selected.includes("Browse catalogue") && !answers.offer?.[0] && !/thrift|jacket/i.test(idea)) {
    add("catalogue", "What can visitors browse?", "Give an example of the items or services you want to list.");
  }
  if(selected.includes("Showcase")) add("showcase","What should the website showcase?","Describe the photos, examples, business information or benefits visitors should see.");
  if (selected.includes("Bookings")) {
    if (productContext) {
      add("bookings", "How should customers reserve a product?", "Choose when the reservation starts.", [HOLD_BEFORE_PAYMENT, RESERVE_AFTER_DEPOSIT, STAFF_CONFIRMATION]);
      const mode = answers.bookings?.[0];
      if (mode === RESERVE_AFTER_DEPOSIT) {
        add("depositRule", "What deposit should a customer pay?", "Enter the amount and currency or the percentage of the item price. Include any refund rule you already know.");
      }
      if (mode === HOLD_BEFORE_PAYMENT || mode === STAFF_CONFIRMATION) {
        add("holdDuration", "When should an unpaid hold expire?", "The item can become available again when the hold ends.", ["15 minutes", "30 minutes", "24 hours", "When staff releases it"]);
      }
      if ([HOLD_BEFORE_PAYMENT, RESERVE_AFTER_DEPOSIT, STAFF_CONFIRMATION].some(option => option === mode)) {
        add("holdVisibility", "What should another shopper see during the hold?", "Choose what happens if another shopper tries to reserve the same item.", lockdownChoices);
      }
      if (reservationTest(answers)) {
        add("reservationTest", "Does this reservation test match what you expect?", "Review the test below. You can approve it, or add your own test.", ["Approve this test", "Use my own test"]);
      }
    } else {
      add("bookings", "What can people book?", "Add the service, duration or availability if you know it.", ["Appointment or service", "Event or class", "Space or equipment"]);
      if (answers.bookings?.[0] === "Appointment or service") {
        questions.push(...workflowQuestions(bookingSteps, "service-booking", answers));
      }
    }
  }
  if(selected.includes("Reports")) add("reports","What would you like a report to tell you?","Name the numbers or events you want to see and who will use the report.");
  if (selected.includes("Product details") || selected.includes("Shopping cart")) {
    add("stock", "How should stock work?", "A one-off jacket needs different availability rules from a product with many sizes.", ["Each item is one of a kind", "Multiple quantities and variants", "Both unique and repeat items"]);
    if (answers.stock?.includes("Each item is one of a kind")) {
      add("soldOut", "What should shoppers see after a one-off item sells?", "Choose how to show its availability.", ["Hide sold-out items", "Keep visible with a sold-out label"]);
    }
  }
  if (selected.includes("Shopping cart")) {
    add("checkout", "Do customers need an account?", "Choose how much customers must do before placing an order.", ["Guest checkout", "Account required", "Guest checkout with optional account"]);
    add("returns", "What are your cancellation and return rules?", "Consider damaged items, incorrect sizes, time limits and who pays return delivery.");
  }
  if (["Delivery", "Both"].includes(answers.fulfilment?.[0]) && selected.includes("Delivery or pickup")) {
    add("deliveryArea", "Where will you deliver, and how are charges calculated?", "Mention cities or pincodes, flat or weight-based charges, and free-delivery thresholds if decided.");

  }

  if (category === "Custom application" || category === "Internal tools and operations") {
    for (const item of customQuestions) {
      questions.push(item);
      if (item.id === "permissions" && answers.permissions?.includes("Different roles get different access")) {
        add("roleRules", "What can each role do?", "For example, a team member submits a request and a manager can approve or return it.");
      }
      if (item.id === "integrations" && answers.integrations?.some(option => option !== "No connections needed" && option !== "To be confirmed")) {
        add("integrationDetails", "Which tools should connect, and what should they share?", "Tell us the tool names and the information the app reads or sends.");
      }
    }
    add("deadline", "When do you want to try the first version?", "A rough date is fine. Let us know if it’s for a demo, pilot or launch.");
    add("budget", "Do you have a budget range in mind?", "A rough range is enough. You can decide later.");
    return questions;
  }
  add("users", "Who is this for?", "Choose your main audience. Add a specific group, such as Gen Z shoppers, if it helps.", ["New customers", "Existing customers or members", "My own team", "Partners"], true);
  add("pages", "What should be in the first release?", "Choose a starting point and add any pages or features you want at launch.",
    profile?.pages ?? (productContext ? ["Product listings and item details", "Ordering or reservations", "Product customisation"] :
    ["Home and services", "Enquiry or contact page", "Booking page", "Portfolio or catalogue"]), true);
  add("content", "Who will supply the content?", "Think about text, photos and branding. Add who will approve it, if known.", ["I will supply all content", "Developer helps prepare content", "We will split the work"]);
  add("deadline", "When do you need it?", "Choose a target or add a date with the year.", ["Within a month", "In the next few months", "No fixed date"]);
  add("budget", "What budget should we plan around?", "Add an amount or range with its currency if you have one.", ["I have a fixed budget", "I have a rough range", "I need an estimate first"]);
  add("success", "What should work before you approve it?", "Choose a check, or describe what someone should be able to finish.",
    profile?.checks ?? (productContext ? ["Find an item and see its details", "Complete a test purchase or reservation", "Update stock as staff"] :
    ["Find the information they need", "Send a test enquiry", "Complete an end-to-end booking", "Approve against the agreed scope"]), true);
  return questions;
}

export function answerStatus(values?: string[]): "missing" | "unconfirmed" | "unclear" | "recorded" {
  const text = values?.join(", ").trim() ?? "";
  if (!text) return "missing";
  if (/to be confirmed|not sure|undecided|recommend|don't know|पता नहीं/i.test(text)) return "unconfirmed";
  if (/\b(quickly|modern|asap|everything|user.friendly)\b/i.test(text)) return "unclear";
  return "recorded";
}

export function discoverySubmission(answers: Answers, questions: Question[]) {
  const guided_answers: GuidedAnswers = { version: 1, answers: questions.flatMap(q => {
    const values = answers[q.id]?.filter(v => v.trim());
    const notes = answers[`${q.id}:notes`]?.filter(v => v.trim()).join(" ");
    if (!values?.length && !notes) return [];
    const approvedTest = q.id === "reservationTest" && values?.includes("Approve this test") ? reservationTest(answers) : undefined;
    const answer = q.id === "reservationTest"
      ? approvedTest ?? (values?.includes("To be confirmed") ? "To be confirmed" : notes || "To be confirmed")
      : (values?.length ? values.join(", ") : "Custom answer") + (notes ? `\nClient detail: ${notes}` : "");
    const question = q.title.replace(/\s+/g, " ").trim();
    return [{ question_id: q.id, question, answer }];
  }) };
  const request_text = ["Client discovery answers", ...guided_answers.answers.map(entry => `${entry.question}\n${entry.answer}`)].join("\n\n");
  return { request_text, guided_answers };
}
