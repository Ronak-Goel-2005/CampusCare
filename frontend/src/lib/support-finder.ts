import type { SupportArea, SupportService } from "@/lib/support";
import type { ServiceItem } from "@/types";

export type FinderService = Pick<SupportService, "slug" | "name" | "summary" | "topics" | "keywords"> & {
  category: SupportArea | "financial";
};

const FINANCIAL_KEYWORDS: Record<string, string[]> = {
  fee_relief: [
    "can't pay my fees", "cannot pay my fees", "can't afford tuition", "help paying fees",
    "financial hardship", "unpaid fees", "overdue tuition", "fee waiver", "financial aid", "money",
  ],
  continuity_grant: [
    "lost their job", "lost my job", "job loss", "reduced income", "lost income",
    "financial setback", "unexpected bills", "emergency expenses", "financial aid", "money problems",
  ],
  fee_extension: [
    "more time to pay", "extra time to pay", "pay my fees later", "pay next month",
    "delay my payment", "fee deadline", "payday",
  ],
};

const CAMPUS_KEYWORDS: Record<string, string[]> = {
  "student-counselling": ["mental health", "talk to someone", "stressed", "worried"],
  "peer-connection": ["make friends", "meet people", "feeling isolated"],
  "exam-wellbeing": ["stressed about exams", "overwhelmed before exams", "worried about tests", "exam stress"],
  "study-skills": ["help studying", "study schedule", "struggling in class"],
  "assessment-guidance": ["assignment extension", "finish an assignment", "late submission", "missed an exam"],
  "accessible-learning-materials": ["accessible slides", "lecture transcripts", "read my course materials"],
  "exam-accommodations": ["extra time in exams", "quiet room for my exam", "exam adjustments"],
  "clinic-access": ["see a doctor", "book a clinic appointment", "clinic opening hours"],
  "medical-leave-support": ["missed classes because i was sick", "medical leave forms", "been ill", "recovering from illness"],
  "meal-support": ["can't afford groceries", "skip meals", "not enough to eat"],
  "hostel-and-housing": ["nowhere to stay", "place to sleep", "find a room"],
};

const STOP_WORDS = new Set([
  "a", "about", "after", "all", "am", "an", "and", "any", "are", "as", "ask", "at", "be",
  "because", "before", "been", "but", "by", "can", "cant", "cannot", "could", "do", "does",
  "extra", "feel", "feeling", "find", "for", "from", "get", "getting", "had", "has", "have",
  "help", "how", "i", "id", "if", "im", "in", "is", "it", "ive", "just", "like", "looking",
  "me", "more", "my", "need", "not", "of", "on", "or", "our", "out", "please", "really",
  "semester", "some", "still", "student", "support", "than", "that", "the", "their", "there",
  "they", "this", "time", "to", "want", "was", "we", "what", "when", "where", "who", "will",
  "with", "would", "you", "your",
]);

const CONTEXT_WORDS = new Set([
  "access", "afford", "campus", "class", "deadline", "exam", "extension",
  "health", "pay", "place", "room", "study", "studying",
]);
const WORD_ALIASES: Record<string, string> = {
  anxious: "anxiety",
  counseling: "counselling",
  counselor: "counsellor",
  lonely: "loneliness",
  paid: "pay",
  paying: "pay",
  payment: "pay",
  stressful: "stress",
  stressed: "stress",
  stressing: "stress",
  test: "exam",
  tuition: "fee",
  worried: "worry",
};

function normalize(text: string) {
  return text.toLowerCase().replace(/[’']/g, "").match(/[a-z0-9]+/g)?.join(" ") ?? "";
}

function searchWords(text: string) {
  return normalize(text).split(" ")
    .filter((word) => /[a-z]/.test(word) && !STOP_WORDS.has(word))
    .map((word) => {
      const singular = word.length > 3 && !/(ss|us|is)$/.test(word)
        ? word.replace(/sses$/, "ss").replace(/([^s])s$/, "$1")
        : word;
      return Object.hasOwn(WORD_ALIASES, singular) ? WORD_ALIASES[singular] : singular;
    });
}

export function finderServices(campus: SupportService[], financial: ServiceItem[]): FinderService[] {
  return [
    ...campus.map((service) => ({
      ...service,
      keywords: [...service.keywords, ...(CAMPUS_KEYWORDS[service.slug] ?? [])],
    })),
    ...financial.map((service): FinderService => ({
      slug: service.slug,
      name: service.name,
      summary: service.short_summary,
      category: "financial",
      topics: [service.name],
      keywords: Object.hasOwn(FINANCIAL_KEYWORDS, service.category) ? FINANCIAL_KEYWORDS[service.category] : [],
    })),
  ];
}

export function suggestServices(description: string, services: FinderService[]) {
  const query = " " + normalize(description) + " ";
  const words = Array.from(new Set(searchWords(description)));
  if (words.length === 0) return [];

  return services.map((service) => {
    const phrases = [service.name, ...service.topics, ...service.keywords].map(normalize);
    const exactPhrase = phrases.some((phrase) => phrase.includes(" ") && query.includes(" " + phrase + " "));
    const title = new Set(searchWords(service.name));
    const keywords = new Set(searchWords(phrases.join(" ")));
    const summary = new Set(searchWords(service.summary));
    const matches = words.filter((word) => keywords.has(word) || summary.has(word));
    const contextualOnly = words.length > 1 && matches.every((word) => CONTEXT_WORDS.has(word));
    const score = exactPhrase || !contextualOnly
      ? (exactPhrase ? 4 : 0) + matches.reduce((weight, word) =>
        weight + (title.has(word) ? 3 : keywords.has(word) ? 2 : 1), 0)
      : 0;
    return { service, score };
  })
    .filter(({ score }) => score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ service }) => service);
}
