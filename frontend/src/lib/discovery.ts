export type Question = { id: string; title: string; options?: string[]; multiple?: boolean; hint: string };
export type Answers = Record<string, string[]>;
export function featureOptions(answers: Record<string, string[]>): string[] {
  const idea = (answers.idea?.[0] ?? "").toLowerCase();
  const project = answers.project?.[0];
  const retail = /\b(thrift\w*|jacket\w*|clothes|clothing|fashion|shop|store|sell|ecommerce|e-commerce)\b/.test(idea);
  const library = /\b(library|libraries|reading room)\b|लाइब्रेरी|पुस्तकालय/.test(idea);
  if (retail || /जैकेट|कपड़े|दुकान|बेचना/.test(idea) || (!library && project === "Online store")) {
    return ["Browse catalogue", "Search and filters", "Product details", "Shopping cart", "Payments", "Delivery or pickup", "Bookings", "Showcase", "Something else"];
  }
  if (library || project === "Library management website") {
    return ["Seat management", "Attendance", "Memberships", "Payments", "Showcase", "Browse catalogue", "Bookings", "Reports", "Something else"];
  }
  if (project === "Portfolio") return ["Showcase", "Contact enquiries", "Bookings", "Something else"];
  return ["Showcase", "Browse catalogue", "Contact enquiries", "Bookings", "Payments", "Something else"];
}
const base: Question[] = [
  {id:"role",title:"How do you work with technology?",options:["Business owner","Student / CSE engineer","Developer / technical team","Operations / production team"],hint:"This helps us ask questions at the right level of detail."},
  {id:"project",title:"What are you planning?",options:["Library management website","Online store","Business website","Portfolio","Custom application"],hint:"Choose the closest starting point. You can describe your own project below."},
  {id:"idea",title:"What should this project help people do?",hint:"Describe your business and what visitors should do. For example, browse thrifted jackets and place an order."}
];
export function questionsFor(answers: Record<string,string[]>): Question[] {
  const selected = answers.features ?? [];
  const questions = [...base, {
    id: "features", title: "What should people be able to do?",
    options: featureOptions(answers), multiple: true,
    hint: "Suggested from your project and description. Select the features you want, or add your own.",
  }];
  const add = (id:string,title:string,hint:string,options?:string[]) => questions.push({id,title,hint,options});
  if (selected.includes("Search and filters")) add("filters","How should shoppers narrow their search?","For clothing, consider size, price, brand, colour and condition.");
  if (selected.includes("Product details")) add("productDetails","What should each product page show?","For thrifted items, consider measurements, condition, photos, price and whether each item is unique.");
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
  if(selected.includes("Browse catalogue")) add("catalogue","What can visitors browse?","Describe the items, categories and availability information you want to display.");
  if(selected.includes("Showcase")) add("showcase","What should the website showcase?","Describe the photos, examples, business information or benefits visitors should see.");
  if(selected.includes("Bookings")) add("bookings","What can people book?","Describe the resource, duration and cancellation rules you know.");
  if(selected.includes("Reports")) add("reports","Which reports would help your team?","For example, occupancy, attendance and membership renewals.");
  if (selected.includes("Product details") || selected.includes("Shopping cart")) {
    add("stock", "How should stock work?", "A one-off jacket needs different availability rules from a product with many sizes.", ["Each item is one of a kind", "Multiple quantities and variants", "Both unique and repeat items"]);
    add("soldOut", "What happens when an item sells out?", "Define what the next customer should see.", ["Hide sold-out items", "Keep visible with a sold-out label", "Allow a restock request"]);
  }
  if (selected.includes("Shopping cart")) {
    add("checkout", "Do customers need an account?", "Choose how much customers must do before placing an order.", ["Guest checkout", "Account required", "Guest checkout with optional account"]);
    add("returns", "What are your cancellation and return rules?", "Consider damaged items, incorrect sizes, time limits and who pays return delivery.");
  }
  if (["Delivery", "Both"].includes(answers.fulfilment?.[0]) && selected.includes("Delivery or pickup")) {
    add("deliveryArea", "Where will you deliver, and how are charges calculated?", "Mention cities or pincodes, flat or weight-based charges, and free-delivery thresholds if decided.");
    add("tracking", "How should customers receive order updates?", "Choose the main notification channel.", ["Email updates", "SMS updates", "WhatsApp updates", "Order status on the website"]);
  }
  if (["Online", "Both"].includes(answers.payment?.[0]) && (selected.includes("Payments") || selected.includes("Memberships"))) {
    add("paymentFailure", "What should happen if payment fails?", "Clarify whether an order or booking exists before successful payment.", ["Keep selection and let the customer retry", "Create a pending order for staff to follow up", "Release the reservation and start again"]);
    add("refunds", "How should refunds be handled?", "Explain who approves refunds and whether processing is manual or integrated with the payment provider.");
  }
  add("users","Who will use the system?","Describe who manages it and who accesses the public website.");
  add("admin", "What should your team be able to manage?", "Describe daily tasks and which staff can view, create, change or delete records.");
  add("pages", "Which pages must be included at launch?", "List the pages, including relevant contact, policy and help pages.");
  add("content", "Who will supply the content?", "Include product photos, copy, prices, logo and any existing records.", ["I will supply all content", "Developer helps prepare content", "Some content exists; the rest needs planning"]);
  add("design", "What should the experience look and feel like?", "Mention reference websites, colours, brand assets and anything to avoid.");
  add("accessibility", "Who should the experience work well for?", "Mention languages, mobile devices, keyboard access and any accessibility needs.");
  add("integrations", "Does it need to connect to any existing tools?", "For example, inventory software, courier services or a spreadsheet. Say none if no connection is needed.");
  add("privacy", "What customer information do you need to collect?", "Mention who can access it, how long to retain it and any export or deletion needs. Avoid entering real customer data here.");
  if(["Student / CSE engineer","Developer / technical team"].includes(answers.role?.[0])) {
    add("technical","Any technical preferences or existing systems?","Optional. Mention a stack, API, authentication method, hosting constraint or existing database.");
  }
  add("deadline","When do you need it?","Give a date and clarify whether it is a demo or final launch.");
  add("budget", "What budget range should the developer plan around?", "A range is enough. You can leave it undecided.");
  add("launch", "Who will handle launch and ongoing maintenance?", "Include domain, hosting, backups, support and handover expectations.");
  add("priority", "What must launch first, and what can wait?", "Separate essential features from later improvements.");
  add("success","How will you decide it is ready?","Describe the tasks that must work before you approve the project.");
  return questions;
}

export function answerStatus(values?: string[]): "missing" | "unconfirmed" | "unclear" | "recorded" {
  const text = values?.join(", ").trim() ?? "";
  if (!text) return "missing";
  if (/to be confirmed|not sure|undecided|recommend|don't know|पता नहीं/i.test(text)) return "unconfirmed";
  if (/\b(quickly|modern|asap|everything|user.friendly)\b/i.test(text)) return "unclear";
  return "recorded";
}

export function discoverySource(answers: Answers, questions: Question[]): string {
  return ["Client discovery answers", ...questions.map(q => {
    const values = answers[q.id]?.filter(v => v.trim());
    const notes = answers[`${q.id}:notes`]?.filter(v => v.trim()).join(" ");
    return `${q.title}\n${values?.length ? values.join(", ") : notes ? "Custom answer" : "To be confirmed"}${notes ? `\nClient detail: ${notes}` : ""}`;
  })].join("\n\n");
}
