const DETAIL_ASK =
  /\b(detail|details|explain|explanation|why|how|steps|walk me through|tell me more|what next|elaborate)\b/i;
const DETAIL_ASK_HI = /विस्तार|समझाओ|क्यों|कैसे|और बताओ|पूरा बताओ/u;

export function customerAskedForDetail(text: string): boolean {
  return DETAIL_ASK.test(text) || DETAIL_ASK_HI.test(text);
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[।.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function isRequiredSentence(sentence: string): boolean {
  return /CARE-TICKET-\d+|RF-\d+|AI assistant|AI सहायक|record|रिकॉर्ड|Shall I|approve|after you approve|will call you|कॉल करेगा|something else|कुछ और/i.test(
    sentence,
  );
}

/** Spoken Care replies stay at two sentences unless the customer asked for detail. */
export function limitSpokenReply(reply: string, customerText: string, maxSentences = 2): string {
  const cleaned = reply.replace(/\s+/g, " ").trim();
  if (!cleaned) return cleaned;
  if (customerAskedForDetail(customerText)) return cleaned;
  const sentences = splitSentences(cleaned);
  if (sentences.length <= maxSentences) return cleaned;

  const required = sentences.filter(isRequiredSentence);
  const picked: string[] = [];
  for (const sentence of required) {
    if (!picked.includes(sentence)) picked.push(sentence);
  }
  for (const sentence of sentences) {
    if (picked.length >= maxSentences) break;
    if (!picked.includes(sentence)) picked.push(sentence);
  }
  const ordered = sentences.filter((sentence) => picked.includes(sentence));
  if (ordered.length <= maxSentences) return ordered.join(" ");
  // Keep required facts inside the two-sentence cap by joining overflow into the last sentence.
  const head = ordered.slice(0, maxSentences - 1);
  const tail = ordered.slice(maxSentences - 1).join(" ");
  return [...head, tail].join(" ");
}

export function firstSpokenSentence(reply: string): string {
  const sentences = splitSentences(reply);
  return sentences[0] || reply.replace(/\s+/g, " ").trim();
}
