import type { Answers, Question } from "./discovery";

const WEATHER_PROJECT = /\b(?:weather (?:forecast(?:ing)? )?|forecast(?:ing)? )(?:app|website|site|dashboard)\b|मौसम (?:का |की )?(?:ऐप|वेबसाइट|डैशबोर्ड)/iu;
const FORECAST = /\b(?:forecasts?|hourly outlook|daily outlook)\b/i;
const ALERTS = /\b(?:weather alerts?|severe weather warnings?|rain alerts?|storm alerts?)\b/i;
const LOCATION = /\b(?:search by (?:city|postcode|postal code|zip code)|(?:use|detect) (?:the |my |their |user['’]s )?(?:current|device) location|manual location search)\b/i;
const DEVICE_LOCATION = /\b(?:use|detect) (?:the |my |their |user['’]s )?(?:current|device) location\b/i;
const COVERAGE = /\b(?:[Ww]orldwide|[Gg]lobally)\b|\b(?:[Cc]over(?:age (?:is|includes))?|[Ll]aunch in|[Ww]eather app for|[Ff]orecasts? for) (?:[A-Z][a-z]+(?: [A-Z][a-z]+){0,3})(?=[\s,.;!?]|$)/;
const HORIZON = /\b(?:\d+[ -]day forecasts?|forecasts? for (?:the next )?\d+ days?|next \d+ days? of forecasts?)\b/i;
const PROVIDER = /\b(?:use|(?:data|forecasts?) from|powered by) (?:the )?(?:OpenWeather(?:Map)?|WeatherAPI(?:\.com)?|Open-Meteo|Visual Crossing|AccuWeather)\b/i;
const REFRESH = /\b(?:refresh|update)(?:es|s)? (?:the )?(?:weather data )?every \d+ (?:minutes?|hours?)\b/i;
const FALLBACK = /\b(?:if|when) (?:location (?:access|permission) is denied|users deny location),? (?:allow|show|use|fall back to) (?:a )?(?:city search|manual search|default city)\b/i;
const ALERT_RULE = /\b(?:rain (?:chance|probability) (?:exceeds|is above) \d+%|official severe weather warnings? only)\b/i;
const ALERT_CHANNEL = /\b(?:send (?:weather )?alerts? (?:by|via) (?:push notification[s]?|email|SMS)|show alerts? in(?:-app| the app))\b/i;
const UNAVAILABLE = /\b(?:show (?:the )?last (?:data|forecast) with (?:its |the )?update time|show unavailable and offer (?:a )?retry)\b/i;

export const weatherFeatures = ["Current conditions", "Forecasts", "Weather alerts", "Something else"];

function context(answers: Answers) {
  return [...(answers.idea ?? []), ...(answers.offer ?? []), ...(answers["project:notes"] ?? [])].join("\n");
}

function stated(text: string, pattern: RegExp) {
  const clauses = text.match(/(?:[^.!?;\n]|\.(?=\w))+(?:[.!?]|$)?/g) ?? [];
  return clauses.some(clause => {
    const match = pattern.exec(clause);
    if (!match || clause.endsWith("?")) return false;
    const before = clause.slice(0, match.index);
    const after = clause.slice(match.index + match[0].length);
    return !/\b(?:no|not|never|without|maybe|might|undecided|unsure|avoid|skip|don't|do not)\b/i.test(before)
      && !/^\s+(?:(?:is|are|would be)\s+)?(?:optional|undecided|not (?:needed|required))\b/i.test(after);
  });
}

export function isWeatherProject(answers: Answers) {
  return stated(context(answers), WEATHER_PROJECT);
}

export function recommendedWeatherFeatures(answers: Answers) {
  const idea = context(answers);
  return [
    /\b(?:current conditions|current temperature|live weather)\b/i.test(idea) ? "Current conditions" : "",
    stated(idea, FORECAST) ? "Forecasts" : "",
    stated(idea, ALERTS) ? "Weather alerts" : "",
  ].filter(Boolean);
}

export function weatherQuestions(answers: Answers): Question[] {
  let facts = [context(answers), ...(answers["features:notes"] ?? [])].join("\n");
  const selected = new Set([...(answers.features ?? []), ...recommendedWeatherFeatures(answers)]);
  const location = answers.weatherLocation?.[0] ?? "";
  const questions: Question[] = [];
  function ask(question: Question, supplied?: RegExp) {
    if (!supplied || !stated(facts, supplied)) {
      questions.push(question);
      facts = [facts, ...(answers[question.id] ?? []), ...(answers[question.id + ":notes"] ?? [])].join("\n");
    }
  }

  ask({ id: "weatherLocation", title: "How should users choose a location?", hint: "This determines whether location permission or a place search is needed.", options: ["Search by city or postcode", "Use device location", "Both search and device location", "Always show a fixed location"] }, LOCATION);
  const deviceLocation = location
    ? ["Use device location", "Both search and device location"].includes(location)
    : stated(facts, DEVICE_LOCATION);
  if (deviceLocation) ask({ id: "weatherLocationFallback", title: "What should happen if location access is denied?", hint: "Choose how users can still get a forecast without granting permission.", options: ["Offer a city search", "Show a default city", "Explain how to grant access"] }, FALLBACK);
  ask({ id: "weatherCoverage", title: "Which areas should the weather app cover at launch?", hint: "If coverage is limited, name the cities, regions, or countries in the notes.", options: ["One city or region", "Selected cities or countries", "Worldwide"] }, COVERAGE);
  if (selected.has("Forecasts") || stated(facts, FORECAST)) ask({ id: "weatherHorizon", title: "How far ahead should people see forecasts?", hint: "Add whether the forecast should be hourly, daily, or both.", options: ["Next 24 hours", "Next 3 days", "Next 7 days", "Next 14 days"] }, HORIZON);
  ask({ id: "weatherProvider", title: "Where should the weather data come from?", hint: "Name an existing provider if you have one, or leave the choice open for the developer.", options: ["Use an existing provider", "Use a public weather API", "Developer to recommend"] }, PROVIDER);
  ask({ id: "weatherRefresh", title: "How often should the app refresh weather data?", hint: "The refresh rate affects how fresh the display is and how many API calls it makes.", options: ["When users open or refresh the screen", "Every 15 minutes", "Every hour"] }, REFRESH);
  if (selected.has("Weather alerts") || stated(facts, ALERTS)) {
    ask({ id: "weatherAlertRule", title: "What should trigger a weather alert?", hint: "Name the weather event, threshold, or official warning to act on." }, ALERT_RULE);
    ask({ id: "weatherAlertChannel", title: "How should users receive weather alerts?", hint: "For example, show alerts in the app or send a notification while it is closed.", options: ["In the app", "Push notification", "Email", "SMS"], multiple: true }, ALERT_CHANNEL);
  }
  ask({ id: "weatherUnavailable", title: "What should the app show if weather data is unavailable?", hint: "Decide whether a cached forecast can be shown and how users will know its age.", options: ["Show last data with its update time", "Show unavailable and offer retry"] }, UNAVAILABLE);
  return questions;
}
