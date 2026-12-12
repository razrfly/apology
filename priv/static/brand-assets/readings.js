const criteria = ["Action","Regret","Ownership","Impact","Repair","Prevention"]
const explanations = [
  "Names what happened.", "Expresses regret or asks for pardon.", "Accepts a role in what happened.",
  "Names an effect on others.", "Offers a specific remedy.", "Names a specific change for next time."
]
const examples = {
  "conor-mcgregor-absolutely-nobody":["Refusal", "The last two words cancel the opening. The crowd hears an apology set up and then refused.", {}],
  "united-airlines-re-accommodate":["Direct", "Munoz apologizes for rearranging travel. The phrase leaves the physical removal and its effect on the passenger unstated.", {"1": "I apologize", "0": "having to re-accommodate these customers"}],
  "united-airlines-full-responsibility":["Acknowledgment", "The company accepts responsibility. The promise to make things right leaves the remedy open in this sentence.", {"2": "we take full responsibility"}],
  "pepsi-pulling-the-kendall-jenner-ad":["Direct", "Pepsi describes a withdrawal already underway. The last sentence switches to a named recipient.", {"4": "removing the content and halting any further rollout", "1": "apologize", "0": "putting Kendall Jenner in this position"}],
  "lizzo-a-new-version-of-grrrls":["Repair", "The revised song is already available. This line reports a correction without explicitly asking for pardon.", {"4": "a new version of 'Grrrls' with a lyric change"}],
  "elon-musk-a-misunderstanding-about-halli":["Direct", "Musk identifies his own misunderstanding. The wording leaves the rest of the public exchange outside the apology’s stated scope.", {"1": "apologize to Halli", "0": "my misunderstanding of his situation"}],
  "maciej-skorza-after-the-polish-cup-final":["Conditional", "Jeżeli means “if.” Skorża names his remarks and apologizes while leaving open whether anyone took offense.", {"0": "moimi wypowiedziami", "1": "przepraszam"}],
  "ariana-grande-a-second-doughnut-apology":["Direct", "The word “again” connects the video to an earlier statement. This time Grande addresses the incident more broadly.", {"1": "apologize again", "0": "the whole doughnut fiasco"}],
  "apple-samsung-a-court-ordered-notice":["Correction", "These are the judge’s words, quoted by Apple. The court required a factual notice. This line expresses no apology.", {}],

  "gordon-ramsay-from-a-spokesperson-to-a-phone-call":["Direct","Ramsay names the hurt and accepts responsibility. The specific comment appears in the background to this excerpt.",{1:"deeply, deeply sorry",2:"I accept full responsibility",3:"the hurt that's been caused"}],
  "franz-liszt-bar-lines-in-the-wrong-places":["Conditional","Liszt is uncertain about the placement of the bars. He still asks for pardon.",{0:"put the bars in the wrong places",1:"Pardon me"}],
  "elon-musk-a-satellite-internet-outage":["Direct","Musk identifies the interruption and promises to address its cause. The excerpt gives no details about how.",{0:"the outage",1:"Sorry",4:"SpaceX will remedy root cause"}],
  "lincoln-to-grant":["Acknowledgment","Lincoln identifies the course he thought Grant should take and admits his judgment was wrong. He gives Grant credit without explicitly expressing regret.",{0:"I thought you should go down the river and join Gen. Banks",2:"I was wrong"}],
  "robert-lewandowski-a-captain-takes-responsibility-for-the-bonus-dispute":["Direct","The captain addresses supporters and identifies his own failure to intervene. The notes follow the Polish wording.",{0:"aferę premiową",1:"Przepraszam kibiców",2:"jako kapitan w odpowiednim momencie tego nie powstrzymałem"}],
  "james-corden-a-rude-remark-at-breakfast":["Acknowledgment","Corden identifies the comment and judges his own conduct.",{0:"I made a rude comment",2:"it was wrong"}],
  "charles-darwin-an-unfair-reading-of-a-paper":["Direct","The phrase “if you can” leaves forgiveness up to Wallace. It does not make Darwin’s request conditional.",{1:"Forgive me",0:"a touch of illiberality about your paper"}],
  "smith-to-rock":["Direct","Smith addresses Chris Rock directly and takes responsibility.",{1:"publicly apologize to you",2:"I was wrong"}],
  "lionel-messi-a-missed-training-session":["Direct","Messi asks his teammates and club for forgiveness. The Spanish excerpt is shorter than the English translation.",{1:"pido obviamente perdón"}],
  "iga-swiatek-trading-a-polish-winter-for-sunshine":["Playful","The warm-weather training post gives this short apology its playful meaning.",{1:"Przepraszam"}],
  "elon-musk-a-second-chance-on-teslas-earnings-call":["Direct","Musk names his behavior on the earlier call.",{1:"apologize",0:"being impolite on the prior call"}],
  "marquis-de-lafayette-a-possible-offense":["Conditional","Lafayette asks for pardon while leaving open whether the other person felt offended.",{1:"I ask your pardon",}]
}

export {criteria, explanations}
export const types = {
  Refusal: "The speaker explicitly declines to apologize.",
  Correction: "The statement clarifies a fact without apologizing.",
  Repair: "The speaker reports a concrete correction.",
  Contingent: "An apology depends on someone else acting first.",
  Courtesy: "This appears to be a courtesy or expression of sympathy.",
  Direct: "The speaker explicitly apologizes or says sorry.",
  Conditional: "The wording leaves the action or its effect open with “if”.",
  Pardon: "The speaker asks to be excused or forgiven.",
  Acknowledgment: "The speaker recognizes an error.",
  Playful: "The context suggests a joke.",
  "Apology mentioned": "The wording refers to an apology. It may describe an earlier statement or give an explanation.",
  Unclassified: "This excerpt needs a closer reading.",
  "Summary only": "There are no quoted words to mark."
}

// Match specific qualifications, avoiding requests such as “if you can forgive me”.
const condition = /\bif (?:my call woke you|you (?:were hurt|felt|were offended)|I (?:hurt|offended|have (?:ever erred|mistaken|written|put|offended)|do not write|talk to|vexed|write little|don’t sit)|an impulse|today I bring|they come too late|my expressions|you ever resented|this is not lengthy)\b/i
const pardon = /\b(?:je vous demande pardon|(?:beg |ask )?your pardon|pardon me|forgive me|excuse me|forgive|excuse|pardons?)\b/i
const regret = /\b(?:I(?:’m|'m| am) (?:so |very )?sorry|sorry|I apologi[sz]e|apologi[sz]e|my apologies|I regret|I am so regretful|I offer 1000 apologies|I owe you the most humble of apologies|this is an apology|przepraszam|je suis désolé|pido (?:disculpas|perdón)|pedi perdão|lo siento)(?!\p{L})/iu
export const version = "wording-2"

// Evidence stays verbatim. Keep negation, and avoid arbitrary nouns after “my”.
const cues = [
  /\b(?:I missed our call|I raised my voice|I shouted|I interrupted you|I missed the point|I misunderstood|I troubled you|not writing|(?:not |having |not having )?(?:replied|written|writing|answered|sent|sending|kept|delayed|troubling|replying|answering|being|scribbling|spending|spent)\b[^,.;:!?…—]{0,46}(?=[,.;:!?…—]|$)|(?:long |late |great |hurried |short |illegible |continued |unusual )*(?:delay(?:s)?|silence|scrawl|prolixity|intrusion|neglect|letter-writing|letter|reply|lateness|outburst|interruption|absence|discourtesy|haste|rudeness|behavior|behaviour|remarks|mistake|error|oversight|omission|handwriting|epistle|brevity|penalty))\b/i,
  null,
  /\b(?:I was wrong|I messed up|we really messed this one up|we simply did a bad job|we missed the mark|I should have acknowledged|I engaged in|it’s not something I should have said|I was out of line|I have done you so much wrong|I misunderstood|my (?:fault|mistake)|(?:I|we) (?:take|accept) (?:full )?responsibility|przeze mnie|meus erros)\b/i,
  /\b(?:you waited half an hour|causing you so much trouble|the eternal trouble I inflict upon you|causing you to have your share of annoyance|I hurt you|disappointing some of you|caused you (?:pain|trouble)|given you so much uneasiness|giving you so much trouble|the trouble I have given you|severe inconvenience imposed upon our customers|inconvenience and concern caused|the impact this caused to each of you)\b/i,
  /\b(?:I can call tonight|I (?:will|can) (?:replace it|refund you|pay you back)|I have refunded you)\b/i,
  /\b(?:Next time I[’']ll set a reminder|I[’']ll set a reminder next time|I will set a reminder next time)\b/i
]

function action(text) {
  const explicit = text.match(/\b(?:I did not sooner thank you|not using more discretion with my choice of words|irresponsible and selfish behavior|for having so long neglected it|not having been able to write to you till now|not having answered the first|not having come to you|not having spent so much solemnity on so simple a matter|not having given rise to such a misunderstanding|indolence about letter-writing|desultory style and illegible scrawl|short notice|heedless breach of good manners|preaching tone|(?:hasty|harebrained|rambling|very incorrect|maddish) letter|(?:horrid|horrible|bad|dreadful) writing|(?:dreadful|confused and horrid) scrawl|studio jest|dreadful joke|absurd remark|short note|horrid delay|deferring this till to-morrow|going into details)\b/i)
  if (explicit) return explicit[0]
  const match = text.match(cues[0])
  if (!match) return
  const prefix = text.slice(0, match.index)
  if (/^(?:I |not )/i.test(match[0])) return match[0]
  if (/(?:excuse|forgive|pardon|sorry|apolog\w*|regret|désolé)[^.;!?]{0,65}\b(?:for|my|this|these|the|that|a|pour ce|for my|having|of)\s*$/i.test(prefix) &&
      !/\b(?:your|his|her|their)\s+$/i.test(prefix)) return match[0]
}

// No archive metadata or browser dependency in the draft path.
export function analyze(text) {
  text = text.trim()
  const marks = {}
  const result = type => ({type, note:types[type], marks, reviewed:false, version})
  if (!text) return result("Summary only")
  if (/^(?:I'm |I’m |I am )?sorry(?: for your loss|, could you repeat that)\b[^.!?]*[.!?]?$/i.test(text)) return result("Courtesy")
  if (/\bI(?:[’']ll| will) apologi[sz]e if you\b/i.test(text)) return result("Contingent")
  const mention = /\bapolog(?:y|ies|i[sz](?:ed|ing))\b/i.test(text) || /\bwill apologi[sz]e\b/i.test(text)
  const sorry = /\bwill apologi[sz]e\b/i.test(text) ? null : text.match(regret)?.[0]
  const request = text.match(pardon)?.[0]
  for (const i of [1,2,3,4,5,0]) {
    const phrase = i === 1 ? sorry || request : i === 0 ? action(text) : text.match(cues[i])?.[0]
    if (!phrase) continue
    const start = text.indexOf(phrase)
    if (/\b(?:not|never|no|isn['’]t|wasn['’]t|don['’]t|won['’]t)\s+$/i.test(text.slice(0,start))) continue
    if (Object.values(marks).some(other => {
      const pos = text.indexOf(other)
      return start < pos + other.length && pos < start + phrase.length
    })) continue
    marks[i] = phrase
  }
  return result((marks[1] || mention) && condition.test(text) ? "Conditional" :
    marks[1] ? (sorry ? "Direct" : "Pardon") : marks[2] ? "Acknowledgment" :
    mention ? "Apology mentioned" : "Unclassified")
}

export function read(slug, text) {
  const example = Object.hasOwn(examples, slug) && examples[slug]
  if (!example || !Object.values(example[2]).every(phrase => text.includes(phrase))) return analyze(text)
  const [type, note, marks] = example
  return {type, note, marks, reviewed:true, version}
}

// Only exact evidence counts as present. Silence in an excerpt stays unresolved.
export function assess(text, slug = "") {
  const reading = read(slug, text)
  const features = criteria.map((name, i) => {
    const phrase = reading.marks[i]
    if (!phrase) return {name, state:"unclear", reason:text.trim() ? "no-match" : "no-quotation"}
    const start = text.indexOf(phrase)
    return {name, state:"present", phrase, start, end:start + phrase.length}
  })
  return {...reading, features}
}

export function element(tag, label, style) {
  const node = document.createElement(tag)
  node.textContent = label
  if (style) node.className = style
  return node
}

export function badge(reading) {
  const node = element("b", reading.type, "word-type")
  node.dataset.type = reading.type
  node.title = reading.note
  return node
}
