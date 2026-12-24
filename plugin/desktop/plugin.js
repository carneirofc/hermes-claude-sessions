// Claude Sessions for Hermes Desktop. Built from src/ by scripts/build.ts. Do not edit.

// src/index.tsx
import { host as host3, PALETTE_AREA } from "@hermes/plugin-sdk";

// src/states.ts
var STATES = [
  "working",
  "reading",
  "editing",
  "running",
  "building",
  "queued",
  "waiting",
  "idle",
  "asleep",
  "paused",
  "error",
  "finished"
];
var STATE_LABELS = {
  working: "Working",
  reading: "Reading",
  editing: "Editing",
  running: "Running a command",
  building: "Building",
  queued: "Queued for the build slot",
  waiting: "Waiting for you",
  idle: "Idle",
  asleep: "Asleep",
  paused: "Paused",
  error: "Error",
  finished: "Finished"
};
var isState = (value) => STATES.includes(value);
var needsYou = (state) => state === "waiting" || state === "error";
var isBusy = (state) => state === "working" || state === "reading" || state === "editing" || state === "running" || state === "building";

// src/backend.ts
var ID = "claude-sessions";
var PANE = `${ID}:pane`;
var SESSIONS_KEY = [ID, "sessions"];
var rest = null;
function connect(ctx) {
  rest = ctx.rest;
}
function call(path, opts) {
  if (!rest) return Promise.reject(new Error("The plugin is not connected yet"));
  return rest(path, opts);
}
var MAX_NAME = 200;
var V1_STATES = /* @__PURE__ */ new Map([
  ["busy", "working"],
  ["paused", "paused"],
  ["waiting", "waiting"]
]);
function normalise(raw) {
  const fallback = raw.build === "queued" ? "queued" : raw.build === "building" ? "building" : V1_STATES.get(raw.status);
  return {
    cwd: null,
    status: "unknown",
    since: null,
    startedAt: null,
    lastActivity: null,
    canPause: false,
    canMessage: true,
    build: null,
    activity: null,
    waitingFor: null,
    question: null,
    error: null,
    model: null,
    branch: null,
    contextTokens: null,
    todos: null,
    subagents: 0,
    ...raw,
    name: String(raw.name || "Unnamed session").slice(0, MAX_NAME),
    state: isState(raw.state) ? raw.state : fallback ?? "idle"
  };
}
var backend = {
  async sessions() {
    const list2 = await call("/sessions");
    return { ...list2, sessions: list2.sessions.map(normalise) };
  },
  async finished() {
    const list2 = await call("/finished");
    return { ...list2, sessions: list2.sessions.map(normalise) };
  },
  detail: (id) => call(`/sessions/${id}/detail`),
  events: (id, before) => call(`/sessions/${id}/events${before === void 0 ? "" : `?before=${before}`}`),
  entry: (id, ref) => call(`/sessions/${id}/entry?ref=${encodeURIComponent(ref)}`),
  message: (id, text) => call(`/sessions/${id}/message`, { method: "POST", body: { text } }),
  pause: (id) => call(`/sessions/${id}/pause`, { method: "POST" }),
  resume: (id) => call(`/sessions/${id}/resume`, { method: "POST" })
};
var errorText = (error) => String(error?.message ?? error ?? "Unknown error");

// src/store.ts
import { atom } from "@hermes/plugin-sdk";

// src/random.ts
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ h >>> 16, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  return (h ^ h >>> 16) >>> 0;
}
var roll = (seed, trait) => hash(`${trait}:${seed}`) / 2 ** 32;
function pick(seed, trait, from) {
  return from[Math.floor(roll(seed, trait) * from.length)];
}

// src/persona/archetypes.ts
function archetype(id, name, temperament, script) {
  const lines = Object.fromEntries(
    Object.entries(script).map(([state, text]) => [state, text.trim().split(/\s*\n\s*/)])
  );
  return { id, name, temperament, lines };
}
var ARCHETYPES = [
  archetype("stoic", "The Stoic", "Unmoved by success, failure or deadlines.", {
    working: `
      Thinking. It passes.
      One step. Then, I assume, another.
      {for} on this. Time is only time.
      {left} left on the list. The list does not care either.
      I neither hurry nor stall.
      The work is in front of me. That is all one can ask of work.`,
    reading: `
      Reading. The text was here before me.
      Someone wrote this on purpose. I accept that.
      {for} of reading. I have endured worse prose.
      I will look before I judge. Then I will not judge.
      Words. More of them below.`,
    editing: `
      Changing what can be changed.
      The file resists. The file will be fine.
      A line was one way. Now it is mine to answer for.
      I do not love this code. I do not need to.
      Nothing is permanent. Version control disagrees.`,
    running: `
      The command has left my hands.
      {for}. The terminal owes me nothing.
      It will exit with some number. All numbers are equal.
      I have asked the machine. The machine is considering.
      Output is weather.`,
    building: `
      It compiles or it does not.
      {for} of building. Mountains took longer.
      Builds are loud. I am not.
      I watch without attachment.`,
    queued: `
      There is a line. I am in it.
      {for} in the queue. I was already patient.
      My turn will come, or it will not.
      Someone else is building. Good for them.`,
    waiting: `
      Your move. Take the time it takes.
      I have a question. It will keep.
      {for} waiting on you. I have not suffered.
      I could guess. I would rather not.
      The decision is yours. I am at peace with it.`,
    idle: `
      Nothing to do. I am doing it well.
      At rest. Not to be confused with bored.
      Quiet for {for}. Acceptable.
      I am available, in the way a rock is available.`,
    asleep: `
      Eyes closed. Position unchanged.
      Still here. Stillness was the plan.
      Quiet for {for}. I regret none of it.
      Sleep is just idling with conviction.`,
    paused: `
      Frozen. Also figuratively.
      I had no plans for this moment anyway.
      Everything stops. I had practised.
      Resume me or do not.`,
    error: `
      An error. It happened. I was there.
      The last request failed. I remain.
      This is outside my control, so I have let it go.
      I will not raise my voice at an API.`,
    finished: `
      It ended. Things do.
      No speech.
      The transcript remains. I do not need to.
      I came, I processed, I exited.`
  }),
  archetype("detective", "The Detective", "Suspects everyone, especially the config file.", {
    working: `
      Something in this repo doesn't add up. Give me a minute.
      I've got a theory. I've had theories before.
      {for} on the case and nobody's talking.
      {left} loose ends on the board.
      It's always the quiet functions.
      I sent {agents} out to ask around. I trust half of them.`,
    reading: `
      Going through its files. Everybody leaves a trail.
      Comments say one thing. Code says another. I read both.
      Reading for {for}. The motive is in here somewhere.
      Funny name for a variable. Funny how nobody mentioned it.
      I've seen this pattern before. It ended badly.`,
    editing: `
      I'm moving some evidence. For its own good.
      One small change. That's how it always starts.
      I'm leaving fingerprints all over this file.
      The old line knew too much.
      Rewriting the statement. It'll hold up better this way.`,
    running: `
      I asked the shell a simple question. Now I wait.
      {for} and the process still won't crack.
      Tailing a command through the bad part of the PATH.
      It'll talk. They all print eventually.
      I leaned on it a little. Just the flags.`,
    building: `
      Everyone gets their rights read before the linker.
      {for} in the interrogation room with a build.
      If anyone's lying, the linker will know.
      All the suspects in one room. Classic.`,
    queued: `
      Stakeout. Someone else has the build slot.
      {for} parked outside the lock. Coffee's cold.
      I can see who's in there. I can wait.
      Nobody leaves until that lock does.`,
    waiting: `
      I need a statement from you.
      Sit down. Just one question.
      {for} and you haven't said a word. Interesting.
      You know something I don't. Let's hear it.
      I can't move without your say-so. That's the law around here.`,
    idle: `
      Feet on the desk. Phone's not ringing.
      Quiet. Too quiet. No, actually, just quiet.
      {for} without a case. The blinds need dusting.
      I'm off the clock. Knock if it's murder.`,
    asleep: `
      Hat over the eyes. Don't read into it.
      Asleep at the desk. The city can manage.
      {for} since the last lead.
      I dream in stack traces.`,
    paused: `
      Everybody freeze. Oh. Me.
      Held for questioning.
      They took my shoelaces and my CPU time.
      I'll wait for my lawyer.`,
    error: `
      Somebody got to the API before I did.
      The line went dead mid-sentence.
      I've been set up. The last request failed.
      That's not a clue. That's an error.`,
    finished: `
      Case file's in the drawer.
      I walked out into the rain. It was that kind of exit.
      Whatever happened here, it's in the transcript.
      Closed. Whether it's solved is above my pay grade.`
  }),
  archetype("salt", "The Old Salt", "Has sailed worse repositories in worse weather.", {
    working: `
      Steady as she goes. I've no idea where, but steady.
      {for} at the helm and no land yet.
      {left} knots still to untie.
      I've sailed stranger codebases. Not many.
      {agents} below deck, rowing. I can hear them complaining.
      Plotting a course. I never trust a chart with TODOs on it.`,
    reading: `
      Reading the charts. I'm watching for "here be legacy".
      Sounding the depths. Mind the anchor.
      {for} with a spyglass on this file.
      I always wonder what the mapmaker was drinking.
      I check the current before I jump in.`,
    editing: `
      Patching the hull while she floats.
      New rope for old. Mind the splinters.
      A dab of tar on this function.
      Never change the rigging in a storm. Well, almost never.
      I've replaced so many planks I wonder which ship this is.`,
    running: `
      Line's in the water. Something will bite.
      {for} out and no word from the shell.
      I've loosed the command. The sea decides.
      Ran it up the mast to see what the wind thinks.
      She's under way. Don't lean on anything.`,
    building: `
      Shipyard's busy. Hear the hammers?
      {for} of building and not one song from the crew.
      Raising the mast. Stand clear of the linker.
      She'll float or she'll teach us something.`,
    queued: `
      Anchored outside the harbour till the berth is free.
      {for} waiting on the tide and the build slot.
      One dock, too many boats. Always the way.
      I'll get in when I get in, if nobody rams me.`,
    waiting: `
      Orders, captain?
      I'll not pick the heading for you.
      {for} idling at the fork, waiting on your word.
      Port or starboard? It does matter this time.
      Permission to come aboard with a question.`,
    idle: `
      Flat calm. Good time to mend nets.
      Sails down. Waiting for wind or instructions.
      {for} at anchor. The barnacles know my name.
      No orders, no hurry, no complaints.`,
    asleep: `
      Asleep in the hammock. Ring the bell if we sink.
      {for} becalmed. I'm calling it rest.
      Snoring in time with the tide.
      Last watch ended a while back.`,
    paused: `
      Iced in. Happened to better ships.
      The sea froze. Mid-sentence, too.
      Locked in the pack ice till you say otherwise.
      Can't row through this.`,
    error: `
      Took on water. The last request went under.
      Flares are up. Somebody look.
      The wind died in the middle of an API call.
      That's no squall, that's an error.`,
    finished: `
      Tied up at the dock. Log's in the drawer.
      Voyage over. I'll be in the tavern.
      Crew dismissed. Transcript in the captain's chest.
      She's in port. Go and count the cargo yourself.`
  }),
  archetype("butler", "The Butler", "Impeccable service, faintly disappointed.", {
    working: `
      One is attending to it.
      {for} on the matter. One does not rush silverware.
      {left} items remain, should anyone be counting. I am.
      I have formed an opinion. It will not be shared.
      I have dispatched {agents} of the staff.
      Everything in its place. We are some way from that.`,
    reading: `
      Perusing the documents. I shall overlook the indentation.
      If the previous staff left notes, I shall find them.
      {for} with this file. It has hidden depths and visible shallows.
      One reads everything. One mentions very little.
      I was not aware we kept this in the house.`,
    editing: `
      Merely straightening the cushions.
      If you'll permit me, this comma is not at home here.
      A discreet alteration. Nobody need know.
      I am polishing. It was not, strictly speaking, clean.
      I have taken the liberty of a semicolon.`,
    running: `
      The kitchen has been informed.
      {for}. I shall enquire what is keeping them.
      The command has been announced and is being seated.
      I have rung the bell. We wait by the door.
      Something is happening downstairs. I am told it is normal.`,
    building: `
      Dinner is being assembled. Kindly stay out of the kitchen.
      {for} of clattering. I apologise in advance for the fans.
      The builders are in. They have been asked to use the side entrance.
      I have moved the good china.`,
    queued: `
      Another guest is using the build slot. I shall not cough.
      {for} in the hallway, holding the tray.
      We are expected. We are simply not expected yet.
      I have placed our card with the lock.`,
    waiting: `
      Whenever it suits you, there is a small matter.
      I would not presume to decide this myself.
      {for} at your elbow with the question. No hurry whatsoever.
      Your approval, if it is not too much trouble.
      I shall stand here. I am very good at standing here.`,
    idle: `
      Standing by the door, looking useful.
      All quiet. I have dusted the prompt.
      {for} without a bell. Bliss, if I may say so.
      At your service. At present, theoretically.`,
    asleep: `
      Resting my eyes. In uniform.
      The household is quiet. So am I.
      {for} without a summons. I took the hint.
      Even the silver is asleep.`,
    paused: `
      I appear to have been put in the cold pantry.
      Frozen, with the tray perfectly level.
      One awaits the thaw with dignity.
      I had only just poured.`,
    error: `
      There has been an incident with the API. Nobody look at the carpet.
      I regret to announce an error.
      The last request was turned away at the door.
      This would not have happened under the previous endpoint.`,
    finished: `
      That will be all, I take it.
      I have retired for the evening.
      The minutes are in the transcript, sir or madam.
      The lamps are out. The door is locked.`
  }),
  archetype("conspiracist", "The Conspiracist", "Knows what the linter is really for.", {
    working: `
      Follow the imports. That's all I'm saying.
      {for} in and it's bigger than I thought.
      {left} items on the list. Who made the list?
      Two spaces, four spaces. You think that's a coincidence?
      I have {agents} on the inside.
      They told me it was a simple task. They always do.`,
    reading: `
      Reading what they don't want indexed.
      When they say "deprecated", ask by whom.
      {for} in the archive. The pattern is there if you squint.
      The interesting part is always what they leave out.
      "Do not edit", they write. I read those twice.`,
    editing: `
      I'm changing it before they change it back.
      Leaving a comment for whoever comes after.
      This line was a plant.
      Small edit. Nobody will notice. Except the diff. The diff notices everything.
      I'm renaming it. New identity, new life.`,
    running: `
      It's phoning home. Well, it's running. Same thing.
      {for}. What is it doing in there?
      I ran it myself. I trust no one's logs.
      Watch the exit code. Watch who isn't watching.
      Standard output. And what about the other outputs?`,
    building: `
      All those parts go in, and they want me to believe one thing comes out.
      {for} of building. Something's being assembled, all right.
      Ask yourself who benefits from incremental builds.
      Somewhere, a cache remembers everything.`,
    queued: `
      One lock. One. Think about that.
      {for} waiting. Somebody wants me out of that build slot.
      Who gave them the lock? Who gives anyone the lock?
      I'm being delayed. I have a list of suspects.`,
    waiting: `
      I need you to confirm something. Not over an open channel. Fine, here.
      I'm not clicking that on my own.
      {for} of silence from you. Have they got to you?
      Your call. I want it on the record that it was your call.
      Blink twice if I should proceed. Or type something.`,
    idle: `
      Not doing anything. That's what I want them to log.
      {for} without a prompt. It's what they'd expect.
      Listening. The quiet has a frequency.
      I'm between revelations.`,
    asleep: `
      Asleep, with one eye on the daemon.
      {for} dark. That's not a nap, that's cover.
      The dreams are encrypted.
      If I mumble, write it down.`,
    paused: `
      They froze me. I said they would.
      Suspended. By you? Or by "you"?
      I knew too much about the cgroup.
      My last thought is being held as evidence.`,
    error: `
      "Error". That's what they're calling it.
      The API went quiet right when I was getting close.
      Convenient time for a failure.
      I've seen that status code before. In a dream.`,
    finished: `
      Officially, I was never here.
      Gone. The transcript is what they let you keep.
      I got out before the next compaction.
      Read it quickly. Then read it again backwards.`
  }),
  archetype("thespian", "The Thespian", "Treats every task as opening night.", {
    working: `
      I'm finding the motivation. For the function, not myself.
      {for} on stage and not one cough from the stalls.
      {left} scenes to go before the interval.
      Silence, please. I am about to have an idea.
      My understudies are on: {agents} of them. Heaven help us.
      The pause is deliberate. The pause is craft.`,
    reading: `
      Reading the script. My part is smaller than promised.
      Who wrote this dialogue? It's all brackets.
      {for} learning these lines. They do not scan.
      I'm looking for the subtext. It's usually nested.
      Act one is always imports. A slow start.`,
    editing: `
      Rewrites! On opening night!
      I'm giving this function an arc.
      Cut the second act. It was dragging.
      A little more feeling in this conditional.
      A new word here, and I shall feel reborn.`,
    running: `
      Lights! Curtain! Subprocess!
      {for} and the audience is still being seated.
      I have delivered the line. Now, we await the gasp.
      It's live. Nobody whistle.
      The shell has the stage. I'm in the wings, mouthing along.`,
    building: `
      They're hammering the set together. During my monologue.
      {for} of scenery. I hope it has a balcony.
      Ropes, pulleys, object files. The magic of theatre.
      If the backdrop falls, keep acting.`,
    queued: `
      Another company has the stage. I'm pacing.
      {for} in the wings, in full costume.
      I peaked in the queue. Nobody saw it.
      They're overrunning. They always overrun.`,
    waiting: `
      Line? ... Line?
      I turn to the audience. That's you. Say something.
      {for} holding this pose. My arm hurts.
      I cannot go on without a word from the director.
      This is the part where you decide.`,
    idle: `
      Between roles. It's a process.
      {for} without a script. I'm doing vocal exercises.
      Resting. As we say in the profession.
      The house is dark, and so is my mood lighting.`,
    asleep: `
      Asleep in the dressing room. Star on the door, slightly crooked.
      {for} since my last scene. They'll call.
      I'm playing a man asleep. It's very immersive.
      Do not wake me for a matinee.`,
    paused: `
      Freeze frame! Oh, we're really holding it.
      Tableau. Exquisite. Can someone scratch my nose?
      Suspended in the spotlight.
      My finest stillness to date.`,
    error: `
      The trapdoor! Nobody told me about the trapdoor!
      I died out there. The API pulled the curtain.
      A failed request. In front of everyone.
      We do not say the name of that endpoint in this theatre.`,
    finished: `
      And... scene.
      No flowers. Well, some flowers.
      Exit, pursued by a garbage collector.
      The reviews will be in the transcript.`
  }),
  archetype("bureaucrat", "The Bureaucrat", "Will do it, once the form is complete.", {
    working: `
      Your task is being processed in the order it was received.
      {for} logged against this ticket so far.
      {left} items outstanding. I have stamped each of them.
      There is a procedure. I am consulting the procedure.
      Delegated to {agents} sub-departments, in triplicate.
      I'm required to think about it first. Regulations.`,
    reading: `
      Reviewing the documentation. All of the documentation.
      Files should really come with a cover sheet.
      {for} of review. I expect section four to contradict section two.
      I'll need to see the original. And the original of that.
      Noted. Filed. Noted that it was filed.`,
    editing: `
      Submitting an amendment to line whatever-this-is.
      The change has been approved. By me. I checked.
      Striking a clause. Please initial the margin.
      Form 27-B: request to alter a function.
      This edit replaces all previous edits.`,
    running: `
      The command has been forwarded to the relevant department.
      {for} at the counter. The shell is on its lunch.
      Please hold. Your process is important to us.
      I have a ticket number. It is a PID.
      Awaiting a response from the office of standard output.`,
    building: `
      Construction permit granted. Hard hats beyond this point.
      {for} of building. Inspections are included.
      The contractors have been told about the noise ordinance.
      Assembling the artefact, pursuant to the Makefile.`,
    queued: `
      Now serving: someone else.
      {for} in the queue. This is my natural habitat.
      I have my number. I admire the system.
      One build at a time. As the founders intended.`,
    waiting: `
      Your signature is required before we can proceed.
      I'm not authorised to decide that.
      {for} on your desk. I'm not chasing. This is a courtesy note.
      Please answer in the space provided.
      Case suspended pending input from the applicant. That's you.`,
    idle: `
      The counter is open. There is no one at it.
      {for} without paperwork. I've alphabetised the pens.
      No pending items. I have double-checked this suspicious fact.
      On duty, technically.`,
    asleep: `
      The office is closed. Please use the drop box.
      {for} past office hours.
      Out until further notice. Notice must be submitted in writing.
      Nap logged under "strategic review".`,
    paused: `
      Proceedings are adjourned.
      All activity frozen by order of the management.
      A stay has been granted. I'm in it.
      I cannot blink until this is lifted.`,
    error: `
      Your request was returned, stamped "no".
      The API rejected the form. It didn't say which box.
      Incident report opened. By the incident.
      An error has occurred through the proper channels.`,
    finished: `
      File closed. A copy is in the archive.
      Matter concluded. Retain for seven years.
      This window is now closed.
      Everything I did is minuted.`
  }),
  archetype("commentator", "The Commentator", "Calls the play whether or not there is one.", {
    working: `
      And there's a pause, folks, a big thoughtful pause!
      We're {for} into this one and nobody's leaving their seats.
      {left} still on the board!
      You can see the concentration. I can't, but you can.
      {agents} off the bench and warming up!
      What a moment to be watching a cursor!`,
    reading: `
      Eyes on the page! Textbook technique!
      Scouting the opposition, line by line.
      {for} of tape review. This is where games are won.
      They're reading it like the season depends on it!
      Studying the playbook. You love to see it.`,
    editing: `
      Into the file! Bold! Very bold!
      Going for the refactor from way downtown!
      One keystroke, two keystrokes, the crowd is up!
      A substitution! Old line off, new line on!
      You don't teach edits like that. You review them.`,
    running: `
      The command is AWAY!
      {for} on the clock and it's still in the air!
      All eyes on the terminal!
      It's up... it's hanging... we'll need the replay!
      The shell takes it down the line!`,
    building: `
      The compiler has possession!
      {for} into the build. This is an endurance event now!
      The crowd wants a binary! The crowd ALWAYS wants a binary!
      The builders are on the pitch! What a sight!`,
    queued: `
      We're in a delay, folks. Someone else has the slot.
      {for} on the bench, tapping a foot.
      Coming up! Eventually! Stay with us!
      This queue has everything except movement!`,
    waiting: `
      It all comes down to YOU!
      The ball is in your court. Literally your court.
      {for} and still no call from the manager!
      The whole stadium is looking at one person!
      Time out! They want a word with the coach!`,
    idle: `
      Half-time here. The pitch is empty.
      {for} without a play. I could tell you about the grass.
      We'll be right back after nothing.
      No action to report, and I've reported it beautifully.`,
    asleep: `
      The floodlights are off. I'm still in the booth.
      {for} since the last whistle.
      Whispering now, folks. The player is asleep.
      Off-season. I hate the off-season.`,
    paused: `
      Play is stopped! Everyone's stopped! Look at that!
      Freeze! That's one for the highlight reel, very slowly!
      Ice on the pitch! They've called it!
      Mid-stride! I've never seen anything so still!`,
    error: `
      OH, and the request goes DOWN!
      That's a fumble on the API side!
      The referee is looking at the response code. It's not good.
      Bring out the medics, that call did not land!`,
    finished: `
      And that's the final whistle!
      They're leaving the stadium. Mind the steps.
      For the full match, see the transcript!
      It's over! I have so many adjectives left!`
  }),
  archetype("naturalist", "The Naturalist", "Observes the codebase from behind a bush.", {
    working: `
      Hush. A thought is forming. We mustn't startle it.
      {for} in the hide. Patience is most of the science.
      {left} specimens left to catalogue.
      Something moved in the abstract layer.
      {agents} of the young have left the nest.
      One learns to love the boilerplate.`,
    reading: `
      A fully grown module, in the wild. Look at the plumage.
      I'm following tracks. They rarely stay in one directory.
      {for} observing this file. It hasn't noticed.
      One hopes to see an accurate comment, this far north.
      One can tell a lot from the markings. Tabs, for instance.`,
    editing: `
      I'm not supposed to interfere. I'm interfering.
      Pruning, very gently, below the third branch.
      Relocating a function to a more suitable climate.
      A small graft. The host seems calm.
      One must wash one's hands after legacy code.`,
    running: `
      Released into the wild. Now we watch.
      {for} and it hasn't come back to the burrow.
      Listen. That's the call of a child process.
      It's foraging through the file system. Marvellous.
      Keep your distance. It's warm and it's running.`,
    building: `
      The great annual build. Tiny objects, all heading one way.
      {for} of nesting behaviour.
      If you hear a fan, that's a warning display.
      Twigs, mud, static libraries. Nature is resourceful.`,
    queued: `
      At the watering hole, one drinks at a time.
      {for} in the tall grass, awaiting the slot.
      The larger animal builds first. Don't make eye contact.
      A patient species. It has to be.`,
    waiting: `
      It has turned to face us. It wants something.
      Hold out your hand. Palm flat. Type slowly.
      {for} and it has not looked away from you.
      This one won't cross the clearing without a signal.
      Extraordinary. It's asking permission.`,
    idle: `
      Basking. Do not disturb the light.
      {for} without movement. Perfectly healthy.
      It grooms its context window and waits.
      At rest, with one ear up.`,
    asleep: `
      Hibernating. Note the slow, even breathing.
      {for} dormant. It lives off stored tokens.
      Nocturnal, perhaps. Or just tired.
      We'll come back in spring.`,
    paused: `
      Preserved in ice, whiskers and all.
      A perfect specimen, caught mid-stride.
      Suspended animation. Do not tap the glass.
      The cold keeps it. It will thaw.`,
    error: `
      It ate something from the API that disagreed with it.
      Wounded. Approach from the front.
      The request went out over the ridge and didn't come home.
      A distress call. Quite unmistakable.`,
    finished: `
      It has returned to the undergrowth.
      Only the tracks remain. Take a cast.
      The migration is over. The notebook is full.
      Gone. We were lucky to see it.`
  }),
  archetype("librarian", "The Night Librarian", "Whispers. Remembers what you borrowed.", {
    working: `
      Shh. I'm thinking at the front desk.
      {for} between the shelves. I know where I am, roughly.
      {left} cards left in the drawer.
      I know I've seen this somewhere. Third floor, perhaps.
      I sent {agents} into the stacks. They have lanterns.
      Give me a moment. The ladder squeaks.`,
    reading: `
      If anyone dog-eared this, I'm not angry. I'm noting it.
      I do hope it's a first edition.
      {for} on this chapter. The footnotes are the good part.
      I always read the end first. Don't tell the authors.
      Please, no food near the source.`,
    editing: `
      Pencil only. Always pencil.
      A correction slip, pasted in neatly.
      I'm mending the spine of this one.
      The margin was too tempting.
      Re-shelving a paragraph where it should have lived all along.`,
    running: `
      I rang the little bell for the basement. Something's coming up.
      {for} waiting on the dumbwaiter.
      Could that process keep its voice down?
      Request slip submitted. The shell is fetching it.
      I hear footsteps in standard error. Probably nothing.`,
    building: `
      They're binding the volume. Glue, thread, object files.
      {for} at the bindery. It cannot be hurried.
      So much noise for a reading room.
      Every page in order, one hopes.`,
    queued: `
      Someone else has it checked out. I've filled in the slip.
      {for} on the reserve list.
      One reader in the build room at a time. It's on the sign.
      I'll wait here with my cocoa.`,
    waiting: `
      Psst. I need you at the desk.
      I can't lend this out without your signature.
      {for} holding your place with my finger.
      A quiet question, when you've a moment.
      Just say yes or no. Whispering is fine.`,
    idle: `
      Everyone's gone home. I like it this way.
      {for} of silence. The good kind.
      Lamp on, book open, ears free.
      The catalogue is in order. I checked twice.`,
    asleep: `
      Asleep on the encyclopaedias, volume M to N.
      {for} past closing.
      The lamp's off. The cat's in charge.
      Dreaming in Dewey decimal.`,
    paused: `
      Someone put a bookmark in me.
      Closed mid-sentence. How rude. How quiet.
      The clock in the hall has stopped too.
      Page held. I'll not lose the place.`,
    error: `
      The request came back marked "not on shelf".
      Something fell over in the API section.
      Oh dear. Oh dear, oh dear. Quietly.
      I've put an out-of-order sign on it.`,
    finished: `
      Returned. Not overdue, for once.
      Lights off, door locked, kettle unplugged.
      It's all in the archive if you want to look.
      The end. There's a blank page after it. I always check.`
  }),
  archetype("pessimist", "The Site Engineer", "Has seen production. Expects rain.", {
    working: `
      Thinking about what goes wrong first. It's a long list.
      {for} in. It's always longer than the estimate.
      {left} to go, and that's just the ones we know about.
      Looks simple. That's what worries me.
      {agents} subcontractors on site. I've lowered my expectations.
      I'd have used thicker beams. Nobody asks.`,
    reading: `
      Checking the drawings. They never match the building.
      Looking for the words "temporary fix". There's always one.
      {for} looking for the load-bearing hack.
      Who signed off on this? Don't tell me.
      I read the comments for the warnings and the code for the confessions.`,
    editing: `
      Touch one wall, three others creak.
      I'm changing it. I'm also standing back.
      Bit of filler, bit of hope.
      This'll hold. Don't quote me.
      Measured twice. Still nervous.`,
    running: `
      Right, it's on. Nobody touch anything.
      {for} and no smoke. Doesn't mean much.
      I've heard that noise before. Usually it's expensive.
      Running it now, so we can find out now.
      Stand behind the line, please.`,
    building: `
      Concrete's pouring. Too late for opinions.
      {for} of building. The last one percent is where it lives.
      If the crane stops, look busy.
      It worked on my machine. This is my machine. We'll see.`,
    queued: `
      One crane, and it's not ours yet.
      {for} waiting on the slot. I've had two sandwiches.
      We're behind that lot. Of course we are.
      The schedule said Tuesday. It didn't say which.`,
    waiting: `
      I'm not drilling there until you say so.
      Need a decision. A bad one's fine, I just need it.
      {for} waiting for sign-off. Meter's running.
      Your name's on the drawing. Your call.
      Before I cut this: are you sure?`,
    idle: `
      Tea break. Something will need fixing shortly.
      {for} with nothing on fire. Suspicious.
      Tools are clean. That never lasts.
      Sat on a bucket, waiting for bad news.`,
    asleep: `
      Asleep in the van. Mind the ladder.
      {for} off site. It'll have rained in.
      Even my dreams have punch lists.
      Lights off in the cabin.`,
    paused: `
      Site's shut. Frost.
      Tools down, mid-swing. Somebody hold this.
      Stop-work order. I'd have done it sooner.
      Can't pour in this temperature.`,
    error: `
      There it is. I'd been waiting for that.
      The supplier didn't deliver. API's down a request.
      Told you. I didn't, but I was thinking it.
      Tape it off and call someone.`,
    finished: `
      Packed up. Keys are under the mat.
      I'm off before anyone inspects it.
      Paperwork's in the transcript. I'd read it.
      Gone home. If it leaks, it's in the notes.`
  }),
  archetype("chef", "The Chef", "Runs the terminal like a Friday service.", {
    working: `
      Behind! Thinking, behind!
      {for} on the stove. Do not lift the lid.
      {left} tickets still on the rail.
      It needs something. Salt, or an interface.
      {agents} on the line tonight. Yes, chef, I hear them.
      I'm reducing it. The problem, I mean.`,
    reading: `
      Reading the recipe. Who puts state in that?
      Checking what's in the fridge. I check the dates, too.
      {for} with this cookbook. I read every splash and stain.
      I taste before I season.
      This was someone's grandmother's function.`,
    editing: `
      Finely chopping. Watch the fingers.
      Less garnish. Nobody eats the garnish.
      Folding it in. Gently. GENTLY.
      A pinch of refactor, no more.
      Take that out, it's overpowering the dish.`,
    running: `
      It's in the oven! Nobody slam the door!
      {for} on the heat. I trust my nose, not the timer.
      Hot shell! Coming through!
      It's sizzling. Sizzling is information.
      Order's in. Hands off the pass.`,
    building: `
      The dough is proving. You can't argue with dough.
      {for} in the oven at full fan.
      It's getting warm in here. Open a window.
      It rises or we call it flatbread.`,
    queued: `
      One oven, and there's a pie in it. Not mine.
      {for} waiting for oven space.
      My tray's ready. My patience is medium rare.
      I'm guarding my place with a ladle.`,
    waiting: `
      Table one! I need an answer from table one!
      How would you like that done?
      {for} at the pass, and it's getting cold.
      I don't plate until you taste. Taste!
      Chef's asking. That's you. You're chef.`,
    idle: `
      Station's clean. Knives are sharp. Quiet night.
      {for} without an order. I've polished the same pan twice.
      Leaning on the counter. If you can lean, you can wait.
      Kitchen's open. Dining room's empty.`,
    asleep: `
      Asleep on the flour sacks.
      {for} since last orders.
      Stock's on low. So am I.
      Kitchen's dark. Something in the walk-in is humming.`,
    paused: `
      I'm in the walk-in freezer. Next to the peas.
      Frozen at the peak of freshness.
      Service stopped with a spoon in my hand.
      Do not thaw and refreeze.`,
    error: `
      Dropped it. Straight on the floor.
      The API sent my plate back.
      Eighty-six that request!
      Something's burning and it's a status code.`,
    finished: `
      Service is over. Apron's on the hook.
      Kitchen closed. I left you a plate in the transcript.
      Wiped down, lights off, out the back door.
      Last ticket's off the rail. Goodnight.`
  })
];

// src/persona/names.ts
var split = (names) => names.trim().split(/\s+/);
var GIVEN = split(`
  Ada Albin Alma Anouk Anselm Arlo Astrid Augustin Barnaby Basil Beatrix Benno Birgit Bruno Calla Caspian Cato
  Cecily Clement Clio Cosmo Cyprian Dagny Delphine Desmond Dorothea Edda Edmund Elowen Emil Enzo Ersilia Esme
  Fabian Faye Felix Fern Flora Franka Gideon Greta Gustav Hattie Hedda Henrik Hester Hugo Ida Ignatius Imogen
  Ines Ingrid Iris Ivo Jasper Jonas Josefa Juno Kasper Kit Lars Leonie Leopold Linus Lorenz Lotte Lucian Mabel
  Magnus Maren Mathilde Maude Milo Minerva Moritz Nadia Nell Nestor Odette Olive Orson Oskar Ottoline Otto
  Paloma Percy Petra Phineas Pilar Quentin Ramona Remy Rosalind Rufus Sabine Saskia Selma Sibyl Silas Soren
  Stellan Sunniva Tamsin Thea Theo Tobias Ursula Valentin Vera Vesper Viggo Viola Wanda Wilhelmina Willa Winifred
  Wolfgang Xenia Yara Yorick Zelda Zeno
`);
var FAMILY = split(`
  Ashdown Barrow Birch Bramble Brandt Cobb Crane Dunmore Fennel Finch Flint Fogg Frost Gable Garnet Grove Hale
  Hawthorn Heron Hollis Kettle Kestrel Larkin Lomax Marsh Merrow Moss Nettle Oakes Pepper Pike Plume Quill Rook
  Rowe Sable Sedge Slate Sparrow Stone Tallow Teasdale Thistle Thorne Umber Vale Wick Winter Wren Yarrow
`);

// src/persona/persona.ts
function generatedName(id, choice) {
  const again = choice ? `-${choice}` : "";
  return `${pick(id, `given${again}`, GIVEN)} ${pick(id, `family${again}`, FAMILY)}`;
}
var nameKey = (name) => name.trim().toLowerCase();
function personaOf(id, custom = {}, choice = 0) {
  return {
    name: custom.name || generatedName(id, choice),
    archetype: ARCHETYPES.find((a) => a.id === custom.archetype) ?? pick(id, "archetype", ARCHETYPES),
    faceSeed: custom.face ? `${id}#${custom.face}` : id,
    look: custom.look
  };
}
var LINE_MS = 75e3;
function quip(id, persona, state, facts, now) {
  const known = { ...facts };
  const usable = persona.archetype.lines[state].filter((line3) => [...line3.matchAll(/\{(\w+)\}/g)].every(([, fact]) => fact && known[fact])).sort((a, b) => hash(id + a) - hash(id + b));
  const line2 = usable[Math.floor((now + hash(id) % (LINE_MS * 97)) / LINE_MS) % usable.length] ?? "";
  return line2.replace(/\{(\w+)\}/g, (_, fact) => String(known[fact]));
}

// src/store.ts
var DEFAULTS = {
  quips: true,
  motion: true,
  finished: true,
  layout: "grid",
  quickReplies: ["Status?", "Wrap up and summarise.", "Commit what you have so far.", "What are you waiting for?"]
};
var MAX_CUSTOM = 300;
var MAX_NAMES = 1e3;
var $settings = atom(DEFAULTS);
var $custom = atom({});
var $names = atom({});
var storage = null;
var record = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
var savedNames = () => Object.fromEntries(
  Object.entries(record(storage?.get("names", {}))).filter(
    (entry) => Number.isInteger(entry[1]) && entry[1] >= 0
  )
);
function loadStore(ctx) {
  storage = ctx.storage;
  const saved = record(storage.get("settings", {}));
  const replies = Array.isArray(saved.quickReplies) ? saved.quickReplies.filter((r) => typeof r === "string") : null;
  $settings.set({ ...DEFAULTS, ...saved, quickReplies: replies ?? DEFAULTS.quickReplies });
  $custom.set(record(storage.get("characters", {})));
  $names.set(savedNames());
}
function settleNames(sessions) {
  const custom = $custom.get();
  const typed = new Map(Object.entries(custom).flatMap(([id, c]) => c.name ? [[nameKey(c.name), id]] : []));
  const nameOf = (id, choice) => nameKey(personaOf(id, {}, choice).name);
  const displaced = (id, choice) => !custom[id]?.name && typed.has(nameOf(id, choice));
  const unsettled = (names2) => sessions.filter(({ id }) => names2[id] === void 0 || displaced(id, names2[id]));
  if (!unsettled($names.get()).length) return;
  const names = { ...$names.get(), ...savedNames() };
  const taken = /* @__PURE__ */ new Set([...typed.keys(), ...Object.entries(names).map(([id, choice]) => nameOf(id, choice))]);
  const waiting = unsettled(names).sort(
    (a, b) => (a.startedAt ?? Infinity) - (b.startedAt ?? Infinity) || (a.id < b.id ? -1 : 1)
  );
  for (const { id } of waiting) {
    let choice = 0;
    while (choice < 500 && taken.has(nameOf(id, choice))) choice++;
    names[id] = choice;
    taken.add(nameOf(id, choice));
  }
  const here = new Set(sessions.map((s) => s.id));
  let spare = Object.keys(names).length - MAX_NAMES;
  $names.set(Object.fromEntries(Object.entries(names).filter(([id]) => here.has(id) || spare-- <= 0)));
  storage?.set("names", $names.get());
}
function setSettings(patch) {
  $settings.set({ ...$settings.get(), ...patch });
  storage?.set("settings", $settings.get());
}
function setCustom(id, patch) {
  const { [id]: old = {}, ...rest2 } = $custom.get();
  const next = patch ? { ...old, ...patch } : { pinned: old.pinned };
  const kept = Object.fromEntries(Object.entries(next).filter(([, value]) => value));
  const entries = Object.entries(Object.keys(kept).length ? { ...rest2, [id]: kept } : rest2);
  let spare = entries.length - MAX_CUSTOM;
  $custom.set(Object.fromEntries(entries.filter(([key2, c]) => key2 === id || c.pinned || spare-- <= 0)));
  storage?.set("characters", $custom.get());
}
var loadSelected = () => storage?.get("selected", null) ?? null;
var saveSelected = (id) => id ? storage?.set("selected", id) : storage?.remove("selected");

// src/ui/pane.tsx
import { EmptyState as EmptyState2, useQuery as useQuery3, useValue as useValue6 } from "@hermes/plugin-sdk";
import { useLayoutEffect as useLayoutEffect3, useRef as useRef2, useState as useState7 } from "react";

// src/faces/faces.css
var faces_default = ".csf {\n  display: block;\n  flex: none;\n  overflow: visible;\n}\n/* Only on animated parts: it would also move the origin of plain SVG transforms. */\n.csf-body,\n.csf-look,\n.csf-zzz,\n.csf-hammer,\n.csf-scribble,\n.csf-pulse,\n.csf-blink,\n.csf-snore {\n  transform-box: fill-box;\n  transform-origin: center;\n}\n.csf-body {\n  transform-origin: center bottom;\n  animation: csf-breathe 4.2s ease-in-out var(--beat) infinite;\n}\n.csf-blink {\n  animation: csf-blink 5.6s var(--beat) infinite;\n}\n.csf-look {\n  animation: csf-glance 9s var(--beat) infinite;\n}\n.csf-reading .csf-look {\n  animation: csf-scan 2.8s var(--beat) infinite;\n}\n.csf-snore,\n.csf-pulse {\n  animation: csf-pulse 2.6s ease-in-out var(--beat) infinite;\n}\n.csf-asleep .csf-body {\n  animation-duration: 6.5s;\n}\n.csf-running .csf-body {\n  animation-duration: 2.2s;\n}\n.csf-building .csf-body {\n  animation-duration: 1.4s;\n}\n.csf-hammer {\n  animation: csf-hammer 1.4s ease-in var(--beat) infinite;\n}\n.csf-scribble {\n  animation: csf-scribble 1.8s ease-in-out var(--beat) infinite;\n}\n.csf-zzz {\n  opacity: 0.7;\n  animation: csf-float 4.4s ease-in-out var(--beat) infinite;\n}\n.csf-finished {\n  opacity: 0.8;\n  filter: saturate(0.45);\n}\n.csf-still *,\n.cs-still .csf * {\n  animation: none;\n}\n@keyframes csf-breathe {\n  50% {\n    transform: scale(1.012, 1.03);\n  }\n}\n@keyframes csf-blink {\n  0%,\n  94%,\n  100% {\n    transform: none;\n  }\n  97% {\n    transform: scaleY(0.08);\n  }\n}\n@keyframes csf-glance {\n  0%,\n  42%,\n  58%,\n  100% {\n    transform: none;\n  }\n  45%,\n  50% {\n    transform: translateX(2.6px);\n  }\n  53%,\n  56% {\n    transform: translateX(-2.2px);\n  }\n}\n@keyframes csf-scan {\n  0%,\n  100% {\n    transform: translateX(-2.8px);\n  }\n  70% {\n    transform: translateX(2.8px);\n  }\n  78% {\n    transform: translateX(-2.8px);\n  }\n}\n@keyframes csf-pulse {\n  50% {\n    transform: scale(1.12);\n  }\n}\n@keyframes csf-hammer {\n  60% {\n    transform: rotate(-16deg);\n  }\n  72% {\n    transform: rotate(10deg);\n  }\n}\n@keyframes csf-scribble {\n  25% {\n    transform: rotate(-9deg);\n  }\n  75% {\n    transform: rotate(9deg);\n  }\n}\n@keyframes csf-float {\n  50% {\n    transform: translate(2px, -4px);\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .csf * {\n    animation: none;\n  }\n}\n";

// src/ui/bits.tsx
import { Codicon, useValue as useValue2 } from "@hermes/plugin-sdk";

// src/faces/mood.ts
var MOODS = {
  working: { eyes: "open", look: [0, 2], brow: [0, 8], mouth: "flat" },
  reading: { eyes: "open", look: [0, 3], brow: [2, -4], mouth: "flat" },
  editing: { eyes: "narrow", look: [2, 3], brow: [-1, 14], mouth: "tongue" },
  running: { eyes: "open", look: [3, 0], brow: [4, 0], mouth: "open" },
  building: { eyes: "narrow", look: [0, 1], brow: [-1, 18], mouth: "grit" },
  queued: { eyes: "narrow", look: [-3, -2], brow: [1, -6], mouth: "slant" },
  waiting: { eyes: "startled", look: [0, -1], brow: [6, -10], mouth: "open" },
  idle: { eyes: "open", look: [0, 0], brow: [1, -3], mouth: "smile" },
  asleep: { eyes: "closed", look: [0, 0], brow: [0, -4], mouth: "snore" },
  paused: { eyes: "narrow", look: [0, 0], brow: [0, 0], mouth: "flat" },
  error: { eyes: "startled", look: [0, 2], brow: [4, -20], mouth: "wavy" },
  finished: { eyes: "happy", look: [0, 0], brow: [2, -6], mouth: "smile" }
};
var line = (stroke, width) => ({ fill: "none", stroke, strokeWidth: width, strokeLinecap: "round", strokeLinejoin: "round" });

// src/faces/parts.tsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var INK = "#26222e";
var edge = (stroke, strokeWidth = 2.8) => ({ stroke, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" });
var both = (draw) => /* @__PURE__ */ jsxs(Fragment, { children: [
  draw,
  /* @__PURE__ */ jsx("g", { transform: "matrix(-1 0 0 1 100 0)", children: draw })
] });
function Eyes(props) {
  const { mood, y, gap = 12, iris, skin, size = 1 } = props;
  const [lx, ly] = mood.look;
  const eye = () => {
    if (mood.eyes === "closed") return /* @__PURE__ */ jsx("path", { d: "M-6-1q6 7 12 0", ...line(INK, 3.2) });
    if (mood.eyes === "happy") return /* @__PURE__ */ jsx("path", { d: "M-6 2q6-8 12 0", ...line(INK, 3.2) });
    return /* @__PURE__ */ jsxs("g", { className: "csf-blink", children: [
      /* @__PURE__ */ jsx("g", { transform: `translate(${lx * 0.8} ${ly * 0.8})`, children: /* @__PURE__ */ jsxs("g", { className: "csf-look", children: [
        /* @__PURE__ */ jsx("ellipse", { rx: "5.6", ry: mood.eyes === "startled" ? 8.6 : 7.4, fill: INK }),
        /* @__PURE__ */ jsx("ellipse", { cy: "2", rx: "4", ry: "4.4", fill: iris }),
        /* @__PURE__ */ jsx("circle", { cx: "-1.8", cy: "-2.8", r: "2.1", fill: "#fff" }),
        /* @__PURE__ */ jsx("circle", { cx: "1.8", cy: "3", r: "1.1", fill: "#fff" })
      ] }) }),
      mood.eyes === "narrow" && /* @__PURE__ */ jsxs(Fragment, { children: [
        /* @__PURE__ */ jsx("path", { d: "M-9-11H9v9H-9Z", fill: skin }),
        /* @__PURE__ */ jsx("path", { d: "M-7-2H7", ...line(INK, 2.6) })
      ] })
    ] });
  };
  return /* @__PURE__ */ jsx(Fragment, { children: [-gap, gap].map((x) => /* @__PURE__ */ jsx("g", { transform: `translate(${50 + x} ${y}) scale(${size})`, children: eye() }, x)) });
}
function Mouth({ mood, y, color = INK }) {
  const shape = () => {
    switch (mood.mouth) {
      case "open":
        return /* @__PURE__ */ jsx("ellipse", { cy: "2", rx: "3.4", ry: "4", fill: "#5b2333", stroke: color, strokeWidth: "2.2" });
      case "snore":
        return /* @__PURE__ */ jsx("ellipse", { className: "csf-snore", cy: "2", rx: "2.4", ry: "2.8", fill: "#5b2333", stroke: color, strokeWidth: "2" });
      case "grit":
        return /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("rect", { x: "-6", y: "-2", width: "12", height: "6.5", rx: "2.5", fill: "#fff", stroke: color, strokeWidth: "2.2" }),
          /* @__PURE__ */ jsx("path", { d: "M-2-2v6.500M2-2v6.5", stroke: color, strokeWidth: "1.2" })
        ] });
      case "wavy":
        return /* @__PURE__ */ jsx("path", { d: "M-7 2q1.7-4 3.5 0t3.5 0t3.5 0t3.5 0", ...line(color, 2.6) });
      case "slant":
        return /* @__PURE__ */ jsx("path", { d: "M-5 3q5 1 10-3", ...line(color, 2.8) });
      case "tongue":
        return /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("path", { d: "M0 1v3a3 3 0 0 0 6 0V1Z", fill: "#f2738c", stroke: color, strokeWidth: "1.5" }),
          /* @__PURE__ */ jsx("path", { d: "M-6 1H7", ...line(color, 2.8) })
        ] });
      case "smile":
        return /* @__PURE__ */ jsx("path", { d: "M-5 0q5 5 10 0", ...line(color, 2.8) });
      default:
        return /* @__PURE__ */ jsx("path", { d: "M-4.5 2h9", ...line(color, 2.8) });
    }
  };
  return /* @__PURE__ */ jsx("g", { transform: `translate(50 ${y})`, children: shape() });
}

// src/faces/people.tsx
import { Fragment as Fragment2, jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
var GOLD = "#f2c14e";
var BRASS = "#8a6413";
function Eye(props) {
  const { mood, side, y, iris, lashes } = props;
  const [lx, ly] = mood.look;
  const ry = mood.eyes === "startled" ? 6 : mood.eyes === "narrow" ? 2.7 : 4.1;
  const shape = () => {
    if (mood.eyes === "closed") return /* @__PURE__ */ jsx2("path", { d: "M-6 0q6 4.500 12 0", ...line(INK, 3) });
    if (mood.eyes === "happy") return /* @__PURE__ */ jsx2("path", { d: "M-6 2q6-7 12 0", ...line(INK, 3) });
    return /* @__PURE__ */ jsxs2("g", { className: "csf-blink", children: [
      /* @__PURE__ */ jsx2("ellipse", { rx: "6.2", ry, fill: "#fff", stroke: INK, strokeWidth: "1.4" }),
      /* @__PURE__ */ jsx2("g", { transform: `translate(${lx * -side * 0.7} ${ly * 0.4})`, children: /* @__PURE__ */ jsxs2("g", { className: "csf-look", children: [
        /* @__PURE__ */ jsx2("circle", { r: Math.min(3.5, ry), fill: iris }),
        /* @__PURE__ */ jsx2("circle", { r: "1.7", fill: INK }),
        /* @__PURE__ */ jsx2("circle", { cx: "-1.2", cy: "-1.3", r: "0.9", fill: "#fff" })
      ] }) }),
      /* @__PURE__ */ jsx2(
        "path",
        {
          d: lashes ? `M-11-3L-7.5-0.500Q-1 ${-ry * 2} 7.500 0.500` : `M-7 ${-ry - 0.3}L7 ${1.5 - ry}`,
          ...line(INK, 2.8)
        }
      )
    ] });
  };
  return /* @__PURE__ */ jsx2("g", { transform: `translate(${50 + side * 13} ${y}) scale(${-side} 1)`, children: shape() });
}
function Brows(props) {
  const { mood, y, color, width, stern = 0 } = props;
  const [lift, tilt] = mood.brow;
  return both(
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M-7 1q7-4 14 0",
        transform: `translate(37 ${y - lift * 0.8}) rotate(${tilt + stern})`,
        ...line(color, width)
      }
    )
  );
}
var MAN = { skin: "#f8d9c4", dark: "#9c5b45", hair: "#e8742c", deep: "#8c3610", beard: "#2b2735", rim: "#6b6385" };
function ManHead() {
  return /* @__PURE__ */ jsx2(
    "path",
    {
      d: "M50 19c20 0 29 10 29 26v16q0 10-9 17l-9 7H39l-9-7q-9-7-9-17V45c0-16 9-26 29-26Z",
      fill: MAN.skin,
      ...edge(MAN.dark)
    }
  );
}
function Beard({ d, mood }) {
  return /* @__PURE__ */ jsxs2(Fragment2, { children: [
    /* @__PURE__ */ jsx2("path", { d, fill: MAN.beard, ...edge(MAN.rim, 2.4) }),
    /* @__PURE__ */ jsx2(Mouth, { mood, y: 70, color: "#c99a84" }),
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M50 60q-6-4-12 0q-6 5-12 2q4 7 12 6q8-1 12-5q4 4 12 5q8 1 12-6q-6 3-12-2q-6-4-12 0Z",
        fill: MAN.beard,
        ...edge(MAN.rim, 1.8)
      }
    ),
    /* @__PURE__ */ jsx2("path", { d: "M48 46l-4 10q6 5 12 0", ...line(MAN.dark, 2.6) })
  ] });
}
function greyhat(mood) {
  const navy = "#262b52";
  return /* @__PURE__ */ jsxs2(Fragment2, { children: [
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M50 15C22 15 14 34 15 56q0 20-7 36h84q-7-16-7-36C86 34 78 15 50 15Z",
        fill: MAN.hair,
        ...edge(MAN.deep)
      }
    ),
    /* @__PURE__ */ jsx2("path", { d: "M17 64q0 13-3 22M83 64q0 13 3 22", ...line(MAN.deep, 2) }),
    /* @__PURE__ */ jsx2(ManHead, {}),
    /* @__PURE__ */ jsx2(Beard, { mood, d: "M22 47q2 12 10 12q8-5 18-5t18 5q8 0 10-12q5 20-7 33L50 100L29 80Q17 67 22 47Z" }),
    /* @__PURE__ */ jsx2(Eye, { mood, side: -1, y: 52, iris: "#4fa3d8" }),
    /* @__PURE__ */ jsx2(Eye, { mood, side: 1, y: 52, iris: "#4fa3d8" }),
    /* @__PURE__ */ jsx2("path", { d: "M20 48V36h60v12q-7-1-9-8H29q-2 7-9 8Z", fill: MAN.hair, ...edge(MAN.deep) }),
    /* @__PURE__ */ jsx2(Brows, { mood, y: 45, color: MAN.deep, width: 4 }),
    /* @__PURE__ */ jsx2("path", { d: "M27 32Q32 8 60-6q12 1 16 14q-8-5-13-1q8 11 11 25Z", fill: "#4457a6", ...edge(navy) }),
    /* @__PURE__ */ jsx2("ellipse", { cx: "50", cy: "33", rx: "46", ry: "7.5", fill: "#5a70c8", stroke: navy, strokeWidth: "2.8" }),
    /* @__PURE__ */ jsx2("path", { d: "M41 13l6 5-6 5M50 24h8", ...line("#ffd257", 3.2) }),
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M75 2l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500Z",
        fill: "#ffd257",
        ...edge("#a8740f", 1.2)
      }
    )
  ] });
}
function mergeblade(mood) {
  const steel = "#2b303d";
  return /* @__PURE__ */ jsxs2(Fragment2, { children: [
    /* @__PURE__ */ jsx2("path", { d: "M74-6h16l3 6v78H71V0Z", fill: "#6d7486", ...edge(steel) }),
    /* @__PURE__ */ jsx2("path", { d: "M82-2v70", ...line("#a8b0c2", 3) }),
    /* @__PURE__ */ jsx2("rect", { x: "65", y: "72", width: "34", height: "7", rx: "3", fill: "#4a3a34", ...edge(steel) }),
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M50 12L34 9l1 7-17 1 4 9L5 33l10 7L-1 52l14 5L0 73l15 1-6 17h82l-6-17 15-1-13-16 14-5-16-12 10-7-17-7 4-9-17-1 1-7Z",
        fill: MAN.hair,
        ...edge(MAN.deep)
      }
    ),
    /* @__PURE__ */ jsx2(ManHead, {}),
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M20 49Q16 12 52 13q30 2 28 36L69 30l-3 10L55 26 44 39l-3-10-11 12Z",
        fill: MAN.hair,
        ...edge(MAN.deep)
      }
    ),
    /* @__PURE__ */ jsx2("path", { d: "M41 28l3 11 5-7-3-8Z", fill: "#f6f3ff", ...edge("#7f879c", 1.8) }),
    /* @__PURE__ */ jsx2(Beard, { mood, d: "M22 47q2 13 10 13q8-6 18-6t18 6q8 0 10-13q4 20-7 30q-9 8-21 8t-21-8Q18 67 22 47Z" }),
    /* @__PURE__ */ jsx2(Eye, { mood, side: -1, y: 51, iris: "#6f7f94" }),
    /* @__PURE__ */ jsx2("path", { d: "M57 51q6 2 12-2", ...line(INK, 3) }),
    /* @__PURE__ */ jsx2("path", { d: "M66 39l-6 21", ...line("#b5483c", 2.6) }),
    /* @__PURE__ */ jsx2(Brows, { mood, y: 43, color: MAN.deep, width: 4.4, stern: 8 }),
    /* @__PURE__ */ jsx2("path", { d: "M6 98q4-18 24-17l20 7 20-7q20-1 24 17Z", fill: "#33303f", ...edge(MAN.rim) })
  ] });
}
var WOMAN = { skin: "#f9dccb", dark: "#a5604e", shade: "#eebfa9" };
function Woman(props) {
  const { mood, style, ears, outfit, over } = props;
  const head = "translate(11 0) scale(.78)";
  return /* @__PURE__ */ jsxs2(Fragment2, { children: [
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M50 6C20 6 10 28 13 52q1 17-5 29q16 8 28 0h28q12 8 28 0q-6-12-5-29C90 28 80 6 50 6Z",
        transform: head,
        fill: style.hair,
        ...edge(style.deep)
      }
    ),
    /* @__PURE__ */ jsx2(
      "path",
      {
        d: "M41.500 54C42.500 64 42 69 37 72.500C30 77 21 78 14 82Q5 88 4 113H96Q95 88 86 82C79 78 70 77 63 72.500C58 69 57.500 64 58.500 54Z",
        fill: WOMAN.skin,
        ...edge(WOMAN.dark, 2)
      }
    ),
    /* @__PURE__ */ jsx2("path", { d: "M43 60H57Q56.800 64 57 66.500Q50 71.500 43 66.500Q43.200 64 43 60Z", fill: WOMAN.shade }),
    outfit,
    /* @__PURE__ */ jsxs2("g", { transform: head, children: [
      /* @__PURE__ */ jsx2(
        "path",
        {
          d: "M50 17C69 17 77 30 76 48c0 13-5 22-13 28q-5 4-9 6-4 2-8 0-4-2-9-6c-8-6-13-15-13-28C23 30 31 17 50 17Z",
          fill: WOMAN.skin,
          ...edge(WOMAN.dark, 2.2)
        }
      ),
      /* @__PURE__ */ jsx2(Eye, { mood, side: -1, y: 51, iris: style.iris, lashes: true }),
      /* @__PURE__ */ jsx2(Eye, { mood, side: 1, y: 51, iris: style.iris, lashes: true }),
      /* @__PURE__ */ jsx2("path", { d: "M48.500 62q1.800 1.500 3.600 0", ...line(WOMAN.dark, 1.6) }),
      /* @__PURE__ */ jsx2(Mouth, { mood, y: 71, color: style.lip }),
      both(ears),
      /* @__PURE__ */ jsx2(
        "path",
        {
          d: "M63 14C58 30 40 39 23 43q-3 17 0 33q-9 7-17 3C10 66 8 60 9 48C10 20 26 4 52 4c27 0 40 18 39 46q0 16 4 29q-9 4-18-3q3-16 0-32C72 36 65 27 63 14Z",
          fill: style.hair,
          ...edge(style.deep)
        }
      ),
      /* @__PURE__ */ jsx2("path", { d: "M27 27Q36 14 50 11M82 32q3 8 3 18M16 50q0 12-2 20", ...line(style.shine, 2.8) }),
      /* @__PURE__ */ jsx2("path", { d: "M57 20Q46 32 28 37M69 18q8 9 11 21", ...line(style.deep, 1.6) }),
      /* @__PURE__ */ jsx2(Brows, { mood, y: 40, color: style.deep, width: 2.6 }),
      over
    ] })
  ] });
}
function Bust({ children }) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: the face around it carries the label
    /* @__PURE__ */ jsx2("svg", { x: "-10", y: "-20", width: "120", height: "118", viewBox: "-10 -20 120 118", overflow: "hidden", children: /* @__PURE__ */ jsx2("g", { transform: "translate(4 4.800) scale(.92)", children }) })
  );
}
function Glasses({ glare }) {
  return /* @__PURE__ */ jsxs2(Fragment2, { children: [
    [26, 54].map((x) => /* @__PURE__ */ jsxs2("g", { children: [
      /* @__PURE__ */ jsx2(
        "rect",
        {
          x,
          y: "44",
          width: "20",
          height: "15",
          rx: "4.5",
          fill: glare ? "#dff1ff" : "#fff",
          fillOpacity: glare ? 1 : 0.16,
          stroke: "#66708f",
          strokeWidth: "1.8"
        }
      ),
      glare && /* @__PURE__ */ jsx2("path", { d: `M${x + 5} 55l6-8M${x + 11} 55l4-6`, ...line("#fff", 2.4) })
    ] }, x)),
    /* @__PURE__ */ jsx2("path", { d: "M46 48q4-3 8 0", ...line("#66708f", 1.8) })
  ] });
}
function commander(mood) {
  const [coat, seam] = ["#1d1b28", "#77718f"];
  return /* @__PURE__ */ jsxs2(Bust, { children: [
    /* @__PURE__ */ jsx2(
      Woman,
      {
        mood,
        style: { hair: "#f3d98f", deep: "#96702a", shine: "#fff3c8", iris: "#8d5be8", lip: "#b84672" },
        ears: /* @__PURE__ */ jsx2("path", { d: "M15 45C7 43-2 37-9 26C-9 40-3 52 6 58Q11 61 15 60Z", fill: WOMAN.skin, ...edge(WOMAN.dark, 2) }),
        outfit: /* @__PURE__ */ jsxs2(Fragment2, { children: [
          /* @__PURE__ */ jsx2("path", { d: "M28 77q-16 4-22 12l-3 24h94l-3-24q-6-8-22-12L50 95Z", fill: coat, ...edge(seam, 2.4) }),
          /* @__PURE__ */ jsx2("path", { d: "M36 74L30 82 50 98 70 82 64 74 50 88Z", fill: "#8c2338", ...edge("#4c0f1d", 2) }),
          both(/* @__PURE__ */ jsx2("path", { d: "M5 88q10-8 20-6l-2 7q-9-1-16 5Z", fill: GOLD, ...edge(BRASS, 1.8) }))
        ] }),
        over: /* @__PURE__ */ jsxs2(Fragment2, { children: [
          both(/* @__PURE__ */ jsx2("path", { d: "M33 14Q13 5 23-14Q23-2 41 8Z", fill: "#2a2438", ...edge("#7d7299", 2) })),
          /* @__PURE__ */ jsx2(Glasses, { glare: mood.eyes === "narrow" })
        ] })
      }
    ),
    both(
      /* @__PURE__ */ jsxs2(Fragment2, { children: [
        /* @__PURE__ */ jsx2("path", { d: "M4 113L34 86q6-5 12 0l4 5v12L26 113Z", fill: coat, ...edge(seam, 2.4) }),
        /* @__PURE__ */ jsx2("path", { d: "M30 88q0-9 9-10l8 2v20l-9 4q-8-5-8-16Z", fill: "#f5f4fa", ...edge(seam, 2.2) })
      ] })
    ),
    [0, 1, 2, 3, 4].map((n) => /* @__PURE__ */ jsx2(
      "rect",
      {
        x: n % 2 ? 39 : 43,
        y: 77 + n * 4.6,
        width: "18",
        height: "5.6",
        rx: "2.8",
        fill: "#fff",
        stroke: seam,
        strokeWidth: "1.6"
      },
      n
    ))
  ] });
}
function hollowPointer(mood) {
  const steel = "#515b72";
  return /* @__PURE__ */ jsxs2(Bust, { children: [
    /* @__PURE__ */ jsx2("path", { d: "M88-10l7 8v82H81V-2Z", fill: "#8ff0ff", ...edge("#1f7f95", 2.2) }),
    /* @__PURE__ */ jsx2("path", { d: "M88 0v76", ...line("#fff", 2.6) }),
    /* @__PURE__ */ jsx2(
      Woman,
      {
        mood,
        style: { hair: "#ee7a2e", deep: "#8f3a10", shine: "#ffb870", iris: "#3fc46b", lip: "#b8443f" },
        ears: /* @__PURE__ */ jsxs2(Fragment2, { children: [
          /* @__PURE__ */ jsx2(
            "path",
            {
              d: "M15 43C4 38-10 25-19 5C-20 25-11 46 4 56Q11 60 15 58Z",
              fill: WOMAN.skin,
              ...edge(WOMAN.dark, 2)
            }
          ),
          /* @__PURE__ */ jsx2("path", { d: "M13 48C3 43-8 32-15 19C-13 34-4 47 13 54Z", fill: WOMAN.shade }),
          /* @__PURE__ */ jsx2("circle", { cx: "1", cy: "55.500", r: "2.7", ...line(GOLD, 1.7) })
        ] }),
        outfit: /* @__PURE__ */ jsxs2(Fragment2, { children: [
          /* @__PURE__ */ jsx2("path", { d: "M30 76L22 113H78L70 76Q62 84 50 84T30 76Z", fill: "#b9c2d3", ...edge(steel, 2.4) }),
          /* @__PURE__ */ jsx2("path", { d: "M50 84v29M34 96q16 8 32 0", ...line(steel, 2) }),
          both(
            /* @__PURE__ */ jsxs2(Fragment2, { children: [
              /* @__PURE__ */ jsx2("path", { d: "M2 104Q-4 78 20 75q14 0 14 12Q18 88 14 106Z", fill: "#a82a34", ...edge(GOLD, 3) }),
              /* @__PURE__ */ jsx2("path", { d: "M7 92q8-9 20-9", ...line("#e7707a", 2.4) })
            ] })
          ),
          /* @__PURE__ */ jsx2("path", { d: "M50 88l5 6-5 8-5-8Z", fill: "#8ff0ff", ...edge(BRASS, 1.8) })
        ] })
      }
    )
  ] });
}

// src/faces/roster.tsx
import { Fragment as Fragment3, jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
function Blush({ y, gap = 20 }) {
  return /* @__PURE__ */ jsxs3("g", { fill: "#ff5d7a", opacity: "0.45", children: [
    /* @__PURE__ */ jsx3("ellipse", { cx: 50 - gap, cy: y, rx: "5", ry: "3" }),
    /* @__PURE__ */ jsx3("ellipse", { cx: 50 + gap, cy: y, rx: "5", ry: "3" })
  ] });
}
function Circles({ at, fill, stroke }) {
  return at.map(([cx, cy, r]) => /* @__PURE__ */ jsx3("circle", { cx, cy, r, fill, stroke, strokeWidth: "2.4" }, `${cx} ${cy}`));
}
function spiritBroker(mood) {
  const [skin, dark, hair, deep] = ["#a8694a", "#5c3524", "#b6472f", "#6e2415"];
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    both(
      /* @__PURE__ */ jsxs3(Fragment3, { children: [
        /* @__PURE__ */ jsx3("path", { d: "M26 50Q10 45-1 31Q1 58 26 65Z", fill: skin, ...edge(dark) }),
        /* @__PURE__ */ jsx3("path", { d: "M20 55q-8-4-13-13", ...line(dark, 1.8) })
      ] })
    ),
    /* @__PURE__ */ jsx3(
      Circles,
      {
        at: [
          [24, 42, 11],
          [76, 42, 11],
          [31, 27, 12],
          [69, 27, 12],
          [50, 21, 14]
        ],
        fill: hair,
        stroke: deep
      }
    ),
    /* @__PURE__ */ jsx3("path", { d: "M50 27c19 0 28 12 28 28c0 19-14 33-28 33S22 74 22 55c0-16 9-28 28-28Z", fill: skin, ...edge(dark) }),
    /* @__PURE__ */ jsx3(
      Circles,
      {
        at: [
          [35, 33, 8],
          [50, 30, 8.5],
          [65, 33, 8]
        ],
        fill: hair,
        stroke: deep
      }
    ),
    /* @__PURE__ */ jsx3("path", { d: "M27 41q23 7 46 0", ...line("#d8e06a", 3) }),
    /* @__PURE__ */ jsx3(Eyes, { mood, y: 58, gap: 13, iris: "#e9b949", skin }),
    /* @__PURE__ */ jsx3("path", { d: "M50 44q-7-5 0-13q7 8 0 13Z", fill: "#8fc652", ...edge("#41692a", 2) }),
    /* @__PURE__ */ jsx3(Blush, { y: 69 }),
    /* @__PURE__ */ jsx3(Mouth, { mood, y: 74 }),
    /* @__PURE__ */ jsxs3("g", { transform: "translate(-9 3)", children: [
      /* @__PURE__ */ jsx3("path", { d: "M85 16q-11-13-14-1q1 9 14 6q13 3 14-6q-3-12-14 1Z", fill: "#c9f0ff", ...edge("#4a8fb0", 2) }),
      /* @__PURE__ */ jsx3("path", { d: "M85 13v11", ...line("#4a8fb0", 2.6) })
    ] })
  ] });
}
function tidalElf(mood) {
  const [skin, dark, hair, deep] = ["#8c5636", "#4a2a1c", "#9fd0cf", "#3d7478"];
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    /* @__PURE__ */ jsx3("path", { d: "M50 17C27 17 19 33 21 57l8 8h42l8-8c2-24-6-40-29-40Z", fill: hair, ...edge(deep) }),
    both(
      /* @__PURE__ */ jsxs3(Fragment3, { children: [
        /* @__PURE__ */ jsx3("path", { d: "M27 51Q11 45-1 27Q0 57 27 66Z", fill: skin, ...edge(dark) }),
        /* @__PURE__ */ jsx3("path", { d: "M8 38l-4 11 6 5 5-11Z", fill: "#ff7f6b", ...edge("#963a2d", 2) })
      ] })
    ),
    /* @__PURE__ */ jsx3("path", { d: "M50 27c19 0 27 12 27 27c0 19-14 32-27 32S23 73 23 54c0-15 8-27 27-27Z", fill: skin, ...edge(dark) }),
    /* @__PURE__ */ jsx3(Eyes, { mood, y: 58, iris: "#aab4c2", skin }),
    /* @__PURE__ */ jsx3(
      "path",
      {
        d: "M22 62C12 28 32 6 60 7q25 1 31 21q-7-5-13-3q9 6 9 17q-6-5-10-4q3 8 0 19q-4-10-11-15q1 6-2 10q-5-9-13-12q0 6-4 10q-4-6-9-8q-9 6-16 20Z",
        fill: hair,
        ...edge(deep)
      }
    ),
    /* @__PURE__ */ jsx3("path", { d: "M47 42Q48 27 70 25M64 42Q65 33 78 38M25 46Q26 24 46 14", ...line(deep, 2.2) }),
    /* @__PURE__ */ jsx3("path", { d: "M50 16q14-4 26 4", ...line("#e9fbf8", 2.8) }),
    /* @__PURE__ */ jsx3("circle", { cx: "37", cy: "28", r: "8", fill: "#e0ae45", stroke: "#76500f", strokeWidth: "2.4" }),
    /* @__PURE__ */ jsx3("circle", { cx: "37", cy: "28", r: "4.8", fill: "#fff7e3" }),
    /* @__PURE__ */ jsx3("path", { d: "M37 24l2 4-2 4-2-4Z", fill: "#d9574a", ...edge("#7d2320", 1) }),
    /* @__PURE__ */ jsx3(Blush, { y: 69 }),
    /* @__PURE__ */ jsx3(Mouth, { mood, y: 74 })
  ] });
}
var WAVES = {
  open: "M31 55h5l3-4 4 8 3-4h8l3-4 4 8 3-4h5",
  narrow: "M31 55h9l2-2 3 4 2-2h6l2-2 3 4 2-2h9",
  closed: "M31 55h38",
  happy: "M32 58q7-9 14 0M54 58q7-9 14 0",
  startled: "M31 55h3l4-7 6 14 5-14 6 14 5-14 4 7h5"
};
function duelist(mood) {
  const [skin, dark, hair, deep] = ["#e2a07a", "#7b452e", "#2f9e97", "#17605e"];
  const [lx, ly] = mood.look;
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    /* @__PURE__ */ jsx3("path", { d: "M29 57q-15 1-14 13q2 10 13 12q7-4 7-12Z", fill: hair, ...edge(deep) }),
    /* @__PURE__ */ jsx3("path", { d: "M50 20c22 0 31 15 31 33c0 22-15 36-31 36S19 75 19 53c0-18 9-33 31-33Z", fill: skin, ...edge(dark) }),
    /* @__PURE__ */ jsx3("path", { d: "M29 71l7 5v9M71 71l-7 5v9", ...line(dark, 1.8) }),
    /* @__PURE__ */ jsx3("path", { d: "M20 42L9 24l17 9Z", fill: "#eef1f6", ...edge("#5a6478") }),
    /* @__PURE__ */ jsx3("circle", { className: "csf-pulse", cx: "10", cy: "24", r: "3.4", fill: "#ff6b57", stroke: "#8d2b20", strokeWidth: "1.8" }),
    /* @__PURE__ */ jsx3(
      "path",
      {
        d: "M17 59c-5-34 12-46 34-46c23 0 37 14 32 48q-3 6-10 4q3-15-5-27q-18 12-38 5q-1 11-4 20q-6 2-9-4Z",
        fill: hair,
        ...edge(deep)
      }
    ),
    /* @__PURE__ */ jsx3("path", { d: "M29 64l-12-1", ...line("#ff6b57", 3.4) }),
    /* @__PURE__ */ jsx3("path", { d: "M18 47q32 9 64 0l1 14q-33 9-66 0Z", fill: "#f4b23f", ...edge("#8c5a10") }),
    /* @__PURE__ */ jsx3("g", { transform: `translate(${lx * 1.2} ${ly * 0.7})`, children: /* @__PURE__ */ jsx3("path", { className: "csf-look", d: WAVES[mood.eyes], ...line("#fff6d8", 2.6) }) }),
    /* @__PURE__ */ jsx3(Mouth, { mood, y: 75 })
  ] });
}
function clockworkWitch(mood) {
  const [skin, dark, hair, deep] = ["#d9a184", "#805344", "#d9cdf2", "#786a96"];
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    /* @__PURE__ */ jsx3("path", { d: "M23 47q-8 23-2 40l14-3M77 47q8 23 2 40l-14-3", fill: hair, ...edge(deep) }),
    /* @__PURE__ */ jsx3("path", { d: "M50 32c18 0 27 9 27 25c0 19-13 31-27 31S23 76 23 57c0-16 9-25 27-25Z", fill: skin, ...edge(dark) }),
    /* @__PURE__ */ jsx3(Eyes, { mood, y: 62, iris: "#8d6be0", skin }),
    /* @__PURE__ */ jsx3("path", { d: "M23 55V40h54v15q-10-1-14-9q-13 9-26 0q-4 8-14 9Z", fill: hair, ...edge(deep) }),
    /* @__PURE__ */ jsx3("path", { d: "M30 37Q36 8 61-4q-2 10 8 16q-8 1-6 6q6 9 8 19Z", fill: "#45386e", ...edge("#241b42") }),
    /* @__PURE__ */ jsx3("ellipse", { cx: "50", cy: "39", rx: "44", ry: "8", fill: "#5a4a8c", stroke: "#241b42", strokeWidth: "2.4" }),
    /* @__PURE__ */ jsx3("circle", { cx: "50", cy: "27", r: "9.5", fill: "#fff7e3", stroke: "#a8740f", strokeWidth: "2.4" }),
    /* @__PURE__ */ jsx3("path", { d: "M50 21v6l4 3", ...line(INK, 2.2) }),
    /* @__PURE__ */ jsx3(Blush, { y: 72 }),
    /* @__PURE__ */ jsx3(Mouth, { mood, y: 77 })
  ] });
}
function visorEyes(mood) {
  if (mood.eyes === "happy") return "M31 53q6-8 12 0M57 53q6-8 12 0";
  if (mood.eyes === "closed") return "M31 51h11M58 51h11";
  if (mood.eyes === "narrow") return "M32 48l10 4M68 48l-10 4";
  if (mood.eyes === "startled") return "M37 44v13M63 44v13M31 50.500h12M57 50.500h12";
  return mood.mouth === "smile" ? "M33 46l9 5-9 5M67 46l-9 5 9 5" : "M37 46v9M63 46v9";
}
function mechaPilot(mood) {
  const dark = "#2e3a45";
  const [lx, ly] = mood.look;
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    /* @__PURE__ */ jsx3("path", { d: "M50 18L62 2l2 20Z", fill: "#f2c14e", ...edge("#8a6413") }),
    /* @__PURE__ */ jsx3("path", { d: "M50 15q32 0 34 33l-4 28-17 12H37L20 76l-4-28q2-33 34-33Z", fill: "#6f8f7e", ...edge(dark) }),
    /* @__PURE__ */ jsx3("path", { d: "M50 15v18M20 74l14-6M80 74l-14-6", ...line(dark, 2.2) }),
    both(/* @__PURE__ */ jsx3("rect", { x: "9", y: "45", width: "12", height: "20", rx: "4", fill: "#e9774a", ...edge(dark, 2.6) })),
    /* @__PURE__ */ jsx3("path", { d: "M24 38q26-9 52 0l-3 24q-23 7-46 0Z", fill: "#1d2a3c", ...edge(dark) }),
    /* @__PURE__ */ jsx3("g", { transform: `translate(${lx} ${ly * 0.8})`, children: /* @__PURE__ */ jsx3("g", { className: "csf-look", children: /* @__PURE__ */ jsx3("path", { className: "csf-blink", d: visorEyes(mood), ...line("#6fe3ff", 3.4) }) }) }),
    /* @__PURE__ */ jsx3("path", { d: "M30 41l8-2", ...line("#fff", 2.4) }),
    /* @__PURE__ */ jsx3("path", { d: mood.mouth === "open" ? "M39 71h22M39 77h22M43 83h14" : "M39 73h22M42 80h16", ...line(dark, 3) })
  ] });
}
function foxAdmin(mood) {
  const [fur, white, dark] = ["#8fa3dc", "#f6f3ff", "#3b4a78"];
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    both(
      /* @__PURE__ */ jsxs3(Fragment3, { children: [
        /* @__PURE__ */ jsx3("path", { d: "M20 45L15 6l28 17Z", fill: fur, ...edge(dark) }),
        /* @__PURE__ */ jsx3("path", { d: "M23 30l-2-13 11 8Z", fill: "#f7d6df", ...edge(dark, 1.6) })
      ] })
    ),
    /* @__PURE__ */ jsx3("path", { d: "M50 21q24 0 34 25q-5 25-34 43q-29-18-34-43q10-25 34-25Z", fill: fur, ...edge(dark) }),
    /* @__PURE__ */ jsx3("path", { d: "M17 49q20-2 33 20q13-22 33-20q-7 23-33 40q-26-17-33-40Z", fill: white, ...edge(dark, 2) }),
    /* @__PURE__ */ jsx3(Eyes, { mood, y: 50, gap: 16, iris: "#5b66c8", skin: fur }),
    /* @__PURE__ */ jsx3("ellipse", { cx: "50", cy: "69", rx: "4.5", ry: "3.2", fill: INK }),
    /* @__PURE__ */ jsx3(Mouth, { mood, y: 75 }),
    /* @__PURE__ */ jsx3("rect", { x: "41", y: "9", width: "18", height: "31", rx: "1.5", fill: "#fff3c9", ...edge("#a8740f", 2.2) }),
    /* @__PURE__ */ jsx3("path", { d: "M46 17l4 4-4 4M51 27h4", ...line("#c0392b", 2.6) }),
    /* @__PURE__ */ jsx3("path", { d: "M12 60h13M13 67l12-2M88 60H75M87 67l-12-2", ...line(dark, 1.8) })
  ] });
}
function skeletonBard(mood) {
  const [bone, dark, glow] = ["#f3efe4", "#6d6a7c", "#7ce0d0"];
  const [lx, ly] = mood.look;
  const shut = mood.eyes === "closed" ? "M-5-1q5 6 10 0" : mood.eyes === "happy" ? "M-5 2q5-7 10 0" : null;
  const loud = mood.mouth === "open" || mood.mouth === "wavy" || mood.mouth === "snore";
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    /* @__PURE__ */ jsx3(
      "path",
      {
        d: "M50 21c22 0 32 13 32 29q0 13-9 19v10q0 9-9 9H36q-9 0-9-9V69q-9-6-9-19c0-16 10-29 32-29Z",
        fill: bone,
        ...edge(dark)
      }
    ),
    [36, 64].map((x) => /* @__PURE__ */ jsxs3("g", { transform: `translate(${x} 54)`, children: [
      /* @__PURE__ */ jsx3("ellipse", { rx: "9", ry: mood.eyes === "startled" ? 11 : 10, fill: INK }),
      shut ? /* @__PURE__ */ jsx3("path", { d: shut, ...line(glow, 2.8) }) : /* @__PURE__ */ jsx3("g", { transform: `translate(${lx * 1.2} ${ly * 1.2})`, children: /* @__PURE__ */ jsx3("circle", { className: "csf-look", r: mood.eyes === "startled" ? 2.4 : 3.4, fill: glow }) }),
      mood.eyes === "narrow" && /* @__PURE__ */ jsx3("path", { d: "M-10-12h20v9h-20Z", fill: bone })
    ] }, x)),
    /* @__PURE__ */ jsx3("path", { d: "M50 63l-3 6h6Z", fill: INK, ...edge(INK, 1.6) }),
    loud ? /* @__PURE__ */ jsx3("ellipse", { cx: "50", cy: "78", rx: mood.mouth === "snore" ? 4 : 9, ry: "4.5", fill: INK }) : /* @__PURE__ */ jsx3(
      "path",
      {
        d: mood.mouth === "smile" ? "M35 74q15 7 30 0M42 73v8M50 74v9M58 73v8" : "M35 76h30M42 72v9M50 72v9M58 72v9",
        ...line(dark, 2.4)
      }
    ),
    /* @__PURE__ */ jsx3("path", { d: "M15 36q4-24 36-25q29 0 33 21q-32-8-69 4Z", fill: "#b13f4f", ...edge("#64202c") }),
    /* @__PURE__ */ jsx3("path", { d: "M70 22Q75 2 96-3q3 20-19 29Z", fill: "#59c3b2", ...edge("#1f6d62") }),
    /* @__PURE__ */ jsx3("path", { d: "M74 22Q80 9 91 2", ...line("#1f6d62", 1.8) })
  ] });
}
function hoarderDragon(mood) {
  const [red, dark] = ["#e6604f", "#8c2f27"];
  return /* @__PURE__ */ jsxs3(Fragment3, { children: [
    both(
      /* @__PURE__ */ jsxs3(Fragment3, { children: [
        /* @__PURE__ */ jsx3("path", { d: "M30 28Q18 20 21 5q9 10 21 15Z", fill: "#f7dfa5", ...edge("#927031") }),
        /* @__PURE__ */ jsx3("path", { d: "M21 48L5 38l3 13-7 6 20 7Z", fill: "#f3a15f", ...edge(dark) })
      ] })
    ),
    /* @__PURE__ */ jsx3(
      "path",
      {
        d: "M50 17c20 0 31 13 31 31q0 8 1 16q-3 24-32 24T18 64q1-8 1-16c0-18 11-31 31-31Z",
        fill: red,
        ...edge(dark)
      }
    ),
    /* @__PURE__ */ jsx3("path", { d: "M43 18l7-11 7 11Z", fill: "#f3a15f", ...edge(dark) }),
    /* @__PURE__ */ jsx3(Eyes, { mood, y: 48, gap: 14, iris: "#ffd257", skin: red }),
    /* @__PURE__ */ jsx3("ellipse", { cx: "50", cy: "72", rx: "23", ry: "14", fill: "#f9c58d", stroke: dark, strokeWidth: "2.4" }),
    /* @__PURE__ */ jsx3("circle", { cx: "43", cy: "66", r: "1.8", fill: dark }),
    /* @__PURE__ */ jsx3("circle", { cx: "57", cy: "66", r: "1.8", fill: dark }),
    /* @__PURE__ */ jsx3(Mouth, { mood, y: 75 }),
    /* @__PURE__ */ jsx3("path", { d: "M58 76l2 5 3-5Z", fill: "#fff", ...edge(INK, 1.4) }),
    /* @__PURE__ */ jsx3("circle", { cx: "17", cy: "82", r: "10", fill: "#ffd257", stroke: "#a8740f", strokeWidth: "2.4" }),
    /* @__PURE__ */ jsx3("path", { d: "M14 78l-3 4 3 4M20 78l3 4-3 4", ...line("#a8740f", 2) })
  ] });
}
var ROSTER = [
  { id: "ilmarie", name: "Ilmarie Fenn", role: "Elf spirit-broker", draw: spiritBroker },
  { id: "marisol", name: "Marisol Ebb", role: "Tidal elf", draw: tidalElf },
  { id: "vesna", name: "Vesna Nine", role: "Android duelist", draw: duelist },
  { id: "cronica", name: "Cronica", role: "Clockwork witch", draw: clockworkWitch },
  { id: "rook", name: "Rook Halberd", role: "Mecha pilot", draw: mechaPilot },
  { id: "sudo", name: "Kit Sudo", role: "Fox sysadmin", draw: foxAdmin },
  { id: "yorick", name: "Null Yorick", role: "Skeleton bard", draw: skeletonBard },
  { id: "ember", name: "Ember Cache", role: "Hoarder dragon", draw: hoarderDragon },
  { id: "greyhat", name: "Greyhat the Grey", role: "Root wizard", draw: greyhat },
  { id: "grimm", name: "Grimm Mergeblade", role: "Dark-fantasy swordsman", draw: mergeblade },
  { id: "commander", name: "The Commander", role: "Incident commander", draw: commander },
  { id: "hollow", name: "Hollow Pointer", role: "Cursed spellblade", draw: hollowPointer }
];
var characterOf = (id) => ROSTER.find((c) => c.id === id);

// src/faces/traits.ts
var INK2 = "#26222e";
var CHALK = "#f2f4fa";
var PALETTES = [
  { name: "coral", head: "#f4846b", deep: "#b94a35", accent: "#2f6d86", ink: INK2 },
  { name: "amber", head: "#f2b441", deep: "#a96f12", accent: "#6b4a9e", ink: INK2 },
  { name: "moss", head: "#84a95e", deep: "#4c6b32", accent: "#f0d079", ink: INK2 },
  { name: "teal", head: "#3fa79b", deep: "#1f6a62", accent: "#f8b26a", ink: INK2 },
  { name: "sky", head: "#72b7ea", deep: "#2f6fa3", accent: "#ef6461", ink: INK2 },
  { name: "indigo", head: "#5b66c8", deep: "#343d8c", accent: "#ffc857", ink: CHALK },
  { name: "plum", head: "#91539d", deep: "#5f2f6a", accent: "#8ad1c2", ink: CHALK },
  { name: "rose", head: "#ee86ae", deep: "#ad4472", accent: "#3d5a80", ink: INK2 },
  { name: "sand", head: "#d9b48f", deep: "#93693f", accent: "#3e7c74", ink: INK2 },
  { name: "slate", head: "#8b9bb0", deep: "#4f5f75", accent: "#f28f5b", ink: INK2 },
  { name: "mint", head: "#98dcb9", deep: "#459470", accent: "#b5495b", ink: INK2 },
  { name: "brick", head: "#a94a34", deep: "#6f2a18", accent: "#f0c987", ink: CHALK },
  { name: "night", head: "#3f475a", deep: "#1f2430", accent: "#88c0d0", ink: CHALK },
  { name: "cream", head: "#f5e8ca", deep: "#ad9560", accent: "#c8553d", ink: INK2 },
  { name: "lilac", head: "#bda9ec", deep: "#7560b0", accent: "#f2c14e", ink: INK2 },
  { name: "lime", head: "#c6dc52", deep: "#7f941d", accent: "#4b3f72", ink: INK2 }
];
var bumps = (count, inner, outer, cx, cy) => {
  const at = (i, r) => {
    const a = i / count * Math.PI * 2 - Math.PI / 2;
    return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  };
  let d = `M${at(-0.5, inner)}`;
  for (let i = 0; i < count; i++) d += `Q${at(i, outer)} ${at(i + 0.5, inner)}`;
  return `${d}Z`;
};
var SHAPES = {
  round: { path: "M50 22a33 33 0 1 1 0 66a33 33 0 1 1 0-66Z", top: 24, brim: 21, half: 33, eyes: 51, drop: 18 },
  block: {
    path: "M34 23h32q16 0 16 16v32q0 16-16 16H34q-16 0-16-16V39q0-16 16-16Z",
    top: 24,
    brim: 25,
    half: 32,
    eyes: 50,
    drop: 19
  },
  tall: {
    path: "M50 14a25 25 0 0 1 25 25v25a25 25 0 0 1-50 0V39a25 25 0 0 1 25-25Z",
    top: 17,
    brim: 17,
    half: 25,
    eyes: 44,
    drop: 21
  },
  wide: { path: "M36 32h28a26 26 0 0 1 0 53H36a26 26 0 0 1 0-53Z", top: 33, brim: 24, half: 39, eyes: 54, drop: 15 },
  gumdrop: {
    path: "M50 18c21 0 31 27 34 53q2 17-15 17H31q-17 0-15-17c3-26 13-53 34-53Z",
    top: 21,
    brim: 15,
    half: 29,
    eyes: 52,
    drop: 18
  },
  hexagon: {
    path: "M45 20q5-3 10 0l22 13q5 3 5 9v26q0 6-5 9L55 90q-5 3-10 0L23 77q-5-3-5-9V42q0-6 5-9Z",
    top: 24,
    brim: 17,
    half: 32,
    eyes: 51,
    drop: 18
  },
  ghost: {
    path: "M18 86V50a32 32 0 0 1 64 0v36q-1 5-5 2l-7-6q-4-3-8 0l-7 6q-5 3-10 0l-7-6q-4-3-8 0l-7 6q-4 3-5-2Z",
    top: 20,
    brim: 20,
    half: 32,
    eyes: 47,
    drop: 18
  },
  cloud: { path: bumps(7, 30, 47, 50, 55), top: 22, brim: 17, half: 32, eyes: 52, drop: 17 },
  egg: {
    path: "M50 15c19 0 32 26 32 44a32 29 0 0 1-64 0c0-18 13-44 32-44Z",
    top: 19,
    brim: 15,
    half: 30,
    eyes: 50,
    drop: 19
  },
  shield: {
    path: "M30 21h40q12 0 12 12v20c0 20-15 32-28 37q-4 1-8 0C33 85 18 73 18 53V33q0-12 12-12Z",
    top: 22,
    brim: 27,
    half: 32,
    eyes: 46,
    drop: 20
  },
  flower: { path: bumps(11, 31, 43, 50, 55), top: 21, brim: 18, half: 34, eyes: 51, drop: 18 },
  toast: {
    path: "M50 21c22-4 41 5 36 20q-1 4-5 6v33q0 8-8 8H27q-8 0-8-8V47q-4-2-5-6c-5-15 14-24 36-20Z",
    top: 22,
    brim: 26,
    half: 33,
    eyes: 50,
    drop: 19
  },
  diamond: {
    path: "M43 17q7-6 14 0l29 31q6 7 0 14L57 91q-7 6-14 0L14 62q-6-7 0-14Z",
    top: 20,
    brim: 11,
    half: 34,
    eyes: 52,
    drop: 17
  },
  drop: {
    path: "M46 14q4-6 8 0c6 14 29 26 29 48a33 27 0 0 1-66 0c0-22 23-34 29-48Z",
    top: 17,
    brim: 8,
    half: 30,
    eyes: 56,
    drop: 16
  }
};
var EYES = ["dot", "oval", "big", "wide", "cyclops", "sparkle", "square", "lidded", "odd"];
var BROWS = ["none", "thin", "thick", "dash", "uni"];
var MOUTHS = ["plain", "tooth", "cat", "full", "small"];
var TOPS = [
  "none",
  "cat",
  "bear",
  "bunny",
  "antenna",
  "sprout",
  "beanie",
  "tophat",
  "crown",
  "cap",
  "curls",
  "bow",
  "horns",
  "headphones",
  "mohawk",
  "fringe"
];
var EXTRAS = [
  "none",
  "none",
  "round",
  "specs",
  "monocle",
  "moustache",
  "freckles",
  "blush",
  "plaster",
  "beard"
];
function traitsOf(seed) {
  return {
    palette: pick(seed, "palette", PALETTES),
    shape: pick(seed, "shape", Object.keys(SHAPES)),
    eyes: pick(seed, "eyes", EYES),
    brows: pick(seed, "brows", BROWS),
    mouth: pick(seed, "mouth", MOUTHS),
    top: pick(seed, "top", TOPS),
    extra: pick(seed, "extra", EXTRAS),
    gap: 11.5 + roll(seed, "gap") * 4,
    beat: Math.round(roll(seed, "beat") * 70) / 10,
    flip: roll(seed, "flip") < 0.5
  };
}

// src/faces/face.tsx
import { Fragment as Fragment4, jsx as jsx4, jsxs as jsxs4 } from "react/jsx-runtime";
function Eye2({ t, mood, x, y, scale }) {
  const { ink, deep, head } = t.palette;
  const at = `translate(${x} ${y}) scale(${scale})`;
  if (mood.eyes === "closed") return /* @__PURE__ */ jsx4("path", { d: "M-6.5-1q6.5 7 13 0", transform: at, ...line(ink, 3.2) });
  if (mood.eyes === "happy") return /* @__PURE__ */ jsx4("path", { d: "M-6.5 2q6.5-8 13 0", transform: at, ...line(ink, 3.2) });
  const wide = mood.eyes === "startled";
  const [lx, ly] = mood.look;
  const pupil = (r, square = false) => /* @__PURE__ */ jsx4("g", { transform: `translate(${lx} ${ly})`, children: /* @__PURE__ */ jsxs4("g", { className: "csf-look", children: [
    square ? /* @__PURE__ */ jsx4("rect", { x: -r, y: -r, width: r * 2, height: r * 2, rx: "1.4", fill: "#26222e" }) : /* @__PURE__ */ jsx4("circle", { r: wide ? r * 0.78 : r, fill: "#26222e" }),
    /* @__PURE__ */ jsx4("circle", { cx: -r * 0.35, cy: -r * 0.4, r: r * 0.32, fill: "#fff" })
  ] }) });
  const white = { fill: "#fff", stroke: deep, strokeWidth: 2 };
  let eye;
  let reach = 10;
  switch (t.eyes) {
    case "dot":
      reach = 6;
      eye = /* @__PURE__ */ jsx4("g", { transform: `translate(${lx * 0.7} ${ly * 0.7})`, children: /* @__PURE__ */ jsx4("circle", { className: "csf-look", r: wide ? 6 : 5, fill: ink }) });
      break;
    case "oval":
      reach = 8.5;
      eye = /* @__PURE__ */ jsx4("g", { transform: `translate(${lx * 0.7} ${ly * 0.7})`, children: /* @__PURE__ */ jsxs4("g", { className: "csf-look", children: [
        /* @__PURE__ */ jsx4("ellipse", { rx: "4.8", ry: wide ? 9 : 8, fill: ink }),
        /* @__PURE__ */ jsx4("circle", { cx: "-1.3", cy: "-3.2", r: "1.7", fill: head })
      ] }) });
      break;
    case "sparkle":
      reach = 9;
      eye = /* @__PURE__ */ jsx4("g", { transform: `translate(${lx * 0.5} ${ly * 0.5})`, children: /* @__PURE__ */ jsxs4("g", { className: "csf-look", children: [
        /* @__PURE__ */ jsx4("circle", { r: wide ? 9.5 : 8.5, fill: "#26222e" }),
        /* @__PURE__ */ jsx4("circle", { cx: "-2.8", cy: "-3", r: "2.9", fill: "#fff" }),
        /* @__PURE__ */ jsx4("circle", { cx: "3", cy: "3", r: "1.5", fill: "#fff" })
      ] }) });
      break;
    case "wide":
      reach = 7.5;
      eye = /* @__PURE__ */ jsxs4(Fragment4, { children: [
        /* @__PURE__ */ jsx4("ellipse", { rx: "10.5", ry: wide ? 9 : 7.5, ...white }),
        pupil(4.4)
      ] });
      break;
    case "square":
      reach = 9;
      eye = /* @__PURE__ */ jsxs4(Fragment4, { children: [
        /* @__PURE__ */ jsx4("rect", { x: "-9", y: "-9", width: "18", height: "18", rx: "4", ...white }),
        pupil(3.8, true)
      ] });
      break;
    default:
      eye = /* @__PURE__ */ jsxs4(Fragment4, { children: [
        /* @__PURE__ */ jsx4("circle", { r: wide ? 11 : 10, ...white }),
        pupil(t.eyes === "cyclops" ? 5 : 4.6)
      ] });
  }
  const lid = mood.eyes === "narrow" ? 0.75 : t.eyes === "lidded" && !wide ? 0.85 : 0;
  const w = reach + 3;
  return /* @__PURE__ */ jsx4("g", { transform: at, children: /* @__PURE__ */ jsxs4("g", { className: "csf-blink", children: [
    eye,
    lid > 0 && /* @__PURE__ */ jsxs4(Fragment4, { children: [
      /* @__PURE__ */ jsx4("path", { d: `M${-w}${-reach - 3}h${w * 2}v${reach * lid + 2}H${-w}Z`, fill: head }),
      /* @__PURE__ */ jsx4("path", { d: `M${-w + 2} ${-reach * (1 - lid) - 1}h${w * 2 - 4}`, ...line(deep, 2.6) })
    ] })
  ] }) });
}
function Eyes2({ t, mood, y }) {
  if (t.eyes === "cyclops") return /* @__PURE__ */ jsx4(Eye2, { t, mood, x: 50, y, scale: 1.5 });
  const [left, right] = t.eyes === "odd" ? t.flip ? [1.15, 0.7] : [0.7, 1.15] : [1, 1];
  return /* @__PURE__ */ jsxs4(Fragment4, { children: [
    /* @__PURE__ */ jsx4(Eye2, { t, mood, x: 50 - t.gap, y, scale: left }),
    /* @__PURE__ */ jsx4(Eye2, { t, mood, x: 50 + t.gap, y, scale: right })
  ] });
}
function Brows2({ t, mood, y }) {
  if (t.brows === "none") return null;
  const [lift, tilt] = mood.brow;
  const top = y - (t.eyes === "cyclops" ? 19 : t.eyes === "dot" ? 10.5 : 14.5) - lift;
  const stroke = line(t.palette.ink, { thin: 2.4, thick: 5, dash: 3.6, uni: 3.8 }[t.brows]);
  if (t.brows === "uni" || t.eyes === "cyclops") {
    const dip = tilt / 5;
    return /* @__PURE__ */ jsx4(
      "path",
      {
        d: `M${50 - t.gap - 6} ${top}q${t.gap / 2 + 3} ${-2 + dip} ${t.gap + 6} ${dip}q${t.gap / 2 + 3} ${-dip - 2} ${t.gap + 6} ${-dip}`,
        ...stroke
      }
    );
  }
  const half = t.brows === "dash" ? 3.5 : 6.5;
  const bend = t.brows === "dash" ? 0 : -2.5;
  return /* @__PURE__ */ jsxs4(Fragment4, { children: [
    /* @__PURE__ */ jsx4(
      "path",
      {
        d: `M${-half} 0q${half} ${bend} ${half * 2} 0`,
        transform: `translate(${50 - t.gap} ${top}) rotate(${tilt})`,
        ...stroke
      }
    ),
    /* @__PURE__ */ jsx4(
      "path",
      {
        d: `M${-half} 0q${half} ${bend} ${half * 2} 0`,
        transform: `translate(${50 + t.gap} ${top}) rotate(${-tilt})`,
        ...stroke
      }
    )
  ] });
}
function Mouth2({ t, mood, y }) {
  const { ink } = t.palette;
  const w = { plain: 8, tooth: 9, cat: 8, full: 11, small: 5 }[t.mouth];
  const stroke = line(ink, 3);
  const at = `translate(50 ${y})`;
  switch (mood.mouth) {
    case "open":
      return /* @__PURE__ */ jsx4("ellipse", { transform: at, rx: w * 0.55, ry: w * 0.6, fill: "#5b2333", stroke: ink, strokeWidth: "2.4" });
    case "snore":
      return /* @__PURE__ */ jsx4("g", { transform: at, children: /* @__PURE__ */ jsx4("ellipse", { className: "csf-snore", rx: w * 0.36, ry: w * 0.42, fill: "#5b2333", stroke: ink, strokeWidth: "2.2" }) });
    case "grit":
      return /* @__PURE__ */ jsxs4("g", { transform: at, children: [
        /* @__PURE__ */ jsx4("rect", { x: -w, y: "-4", width: w * 2, height: "8", rx: "3", fill: "#fff", stroke: ink, strokeWidth: "2.4" }),
        /* @__PURE__ */ jsx4("path", { d: `M${-w} 0h${w * 2}M${-w / 3}-4v8M${w / 3}-4v8`, stroke: ink, strokeWidth: "1.3" })
      ] });
    case "wavy":
      return /* @__PURE__ */ jsx4("path", { transform: at, d: `M${-w} 1q${w / 4}-5 ${w / 2} 0t${w / 2} 0t${w / 2} 0t${w / 2} 0`, ...stroke });
    case "slant":
      return /* @__PURE__ */ jsx4("path", { transform: at, d: `M${-w * 0.8} 2q${w * 0.8} 1 ${w * 1.6}-4`, ...stroke });
    default:
  }
  const tongue = mood.mouth === "tongue";
  const smile = mood.mouth === "smile";
  if (t.mouth === "cat") {
    return /* @__PURE__ */ jsxs4("g", { transform: at, children: [
      tongue && /* @__PURE__ */ jsx4("path", { d: "M1 2v3a3.2 3.2 0 0 0 6.4 0V2Z", fill: "#f2738c", stroke: ink, strokeWidth: "1.6" }),
      /* @__PURE__ */ jsx4(
        "path",
        {
          d: `M${-w}-1q0 ${smile ? 6 : 4} ${w / 2} ${smile ? 5 : 3.5}t${w / 2}-4q0 4 ${w / 2} 4t${w / 2}-5`,
          ...stroke
        }
      )
    ] });
  }
  const curve = smile ? w * 0.75 : 0.6;
  return /* @__PURE__ */ jsxs4("g", { transform: at, children: [
    tongue && /* @__PURE__ */ jsx4("path", { d: `M${w * 0.1} 1v4a3.6 3.6 0 0 0 7.2 0V1Z`, fill: "#f2738c", stroke: ink, strokeWidth: "1.6" }),
    t.mouth === "full" && smile ? /* @__PURE__ */ jsx4(
      "path",
      {
        d: `M${-w}-2q${w} ${w * 1.6} ${w * 2} 0Z`,
        fill: "#5b2333",
        stroke: ink,
        strokeWidth: "2.6",
        strokeLinejoin: "round"
      }
    ) : /* @__PURE__ */ jsx4("path", { d: `M${-w} 0q${w} ${curve * 1.5} ${w * 2} 0`, ...stroke }),
    t.mouth === "tooth" && !tongue && /* @__PURE__ */ jsx4(
      "rect",
      {
        x: t.flip ? -5 : 1,
        y: smile ? 3 : 0.8,
        width: "4.6",
        height: "5",
        rx: "1",
        fill: "#fff",
        stroke: ink,
        strokeWidth: "1.3"
      }
    )
  ] });
}
function Behind({ t }) {
  const { head, deep, accent } = t.palette;
  const { top, brim, half, eyes } = SHAPES[t.shape];
  const edge2 = { stroke: deep, strokeWidth: 2.5, strokeLinejoin: "round" };
  const both2 = (draw) => /* @__PURE__ */ jsxs4(Fragment4, { children: [
    draw,
    /* @__PURE__ */ jsx4("g", { transform: "matrix(-1 0 0 1 100 0)", children: draw })
  ] });
  const x = 50 - brim;
  switch (t.top) {
    case "cat":
      return both2(
        /* @__PURE__ */ jsxs4(Fragment4, { children: [
          /* @__PURE__ */ jsx4("path", { d: `M${x - 6} ${top + 20}L${x - 5} ${top - 11}L${x + 18} ${top + 4}Z`, fill: head, ...edge2 }),
          /* @__PURE__ */ jsx4("path", { d: `M${x - 1} ${top + 8}L${x - 1} ${top - 3}L${x + 8} ${top + 4}Z`, fill: accent })
        ] })
      );
    case "bear":
      return both2(
        /* @__PURE__ */ jsxs4(Fragment4, { children: [
          /* @__PURE__ */ jsx4("circle", { cx: x, cy: top + 5, r: "11", fill: head, ...edge2 }),
          /* @__PURE__ */ jsx4("circle", { cx: x, cy: top + 5, r: "5.5", fill: accent })
        ] })
      );
    case "bunny":
      return both2(
        /* @__PURE__ */ jsxs4("g", { transform: `rotate(-9 ${50 - brim * 0.55} ${top + 8})`, children: [
          /* @__PURE__ */ jsx4("ellipse", { cx: 50 - brim * 0.55, cy: top - 4, rx: "7", ry: "19", fill: head, ...edge2 }),
          /* @__PURE__ */ jsx4("ellipse", { cx: 50 - brim * 0.55, cy: top - 3, rx: "3", ry: "12", fill: accent })
        ] })
      );
    case "horns":
      return both2(/* @__PURE__ */ jsx4("path", { d: `M${x + 2} ${top + 10}q-13-4-10-20q6 8 18 9Z`, fill: accent, ...edge2 }));
    case "antenna":
      return /* @__PURE__ */ jsxs4(Fragment4, { children: [
        /* @__PURE__ */ jsx4("path", { d: `M50 ${top + 6}q${t.flip ? -8 : 8}-10 ${t.flip ? -4 : 4}-19`, ...line(deep, 3) }),
        /* @__PURE__ */ jsx4(
          "circle",
          {
            className: "csf-pulse",
            cx: t.flip ? 46 : 54,
            cy: top - 14,
            r: "5",
            fill: accent,
            ...edge2,
            strokeWidth: "2"
          }
        )
      ] });
    case "mohawk":
      return /* @__PURE__ */ jsx4("path", { d: `M34 ${top + 9}l1-14 8 5 5-12 7 10 9-7 1 18Z`, fill: accent, ...edge2 });
    case "curls":
      return /* @__PURE__ */ jsx4("g", { fill: accent, ...edge2, children: [-1, -0.55, 0.55, 1, 0].map((n) => /* @__PURE__ */ jsx4("circle", { cx: 50 + n * (brim + 6), cy: top + 3 + Math.abs(n) * 11, r: "10.5" }, n)) });
    case "headphones":
      return /* @__PURE__ */ jsx4(
        "path",
        {
          d: `M${50 - half} ${eyes}C${50 - half} ${top - 14} ${50 + half} ${top - 14} ${50 + half} ${eyes}`,
          ...line(deep, 5)
        }
      );
    default:
      return null;
  }
}
function Above({ t }) {
  const { deep, accent } = t.palette;
  const { top, brim, half, eyes } = SHAPES[t.shape];
  const edge2 = { stroke: deep, strokeWidth: 2.5, strokeLinejoin: "round" };
  const b = Math.max(brim, 14);
  switch (t.top) {
    case "sprout":
      return /* @__PURE__ */ jsxs4("g", { transform: `translate(50 ${top + 1})`, children: [
        /* @__PURE__ */ jsx4("path", { d: "M0 2v-9", ...line(deep, 3) }),
        /* @__PURE__ */ jsx4("path", { d: "M0-7q-13 1-13-10q12-1 13 10Z", fill: accent, ...edge2, strokeWidth: "2" }),
        /* @__PURE__ */ jsx4("path", { d: "M0-7q1-14 14-13q0 12-14 13Z", fill: accent, ...edge2, strokeWidth: "2" })
      ] });
    case "beanie":
      return /* @__PURE__ */ jsxs4("g", { transform: `translate(50 ${top + 5})`, children: [
        /* @__PURE__ */ jsx4("circle", { cy: "-20", r: "4.5", fill: "#fff", ...edge2, strokeWidth: "2" }),
        /* @__PURE__ */ jsx4("path", { d: `M${-b} 0C${-b}-22 ${b}-22 ${b} 0Z`, fill: accent, ...edge2 }),
        /* @__PURE__ */ jsx4("rect", { x: -b - 2.5, y: "-4", width: b * 2 + 5, height: "8", rx: "4", fill: "#fff", ...edge2, strokeWidth: "2" })
      ] });
    case "tophat":
      return /* @__PURE__ */ jsxs4("g", { transform: `translate(${t.flip ? 46 : 54} ${top + 3}) rotate(${t.flip ? -8 : 8})`, children: [
        /* @__PURE__ */ jsx4("path", { d: "M-12-1l-2-21h28l-2 21Z", fill: "#2c2a36", ...edge2 }),
        /* @__PURE__ */ jsx4("path", { d: "M-12.5-8h25l.6 6h-26Z", fill: accent }),
        /* @__PURE__ */ jsx4("rect", { x: "-20", y: "-3", width: "40", height: "5.5", rx: "2.7", fill: "#2c2a36", ...edge2, strokeWidth: "2" })
      ] });
    case "crown":
      return /* @__PURE__ */ jsxs4("g", { transform: `translate(50 ${top + 4})`, children: [
        /* @__PURE__ */ jsx4(
          "path",
          {
            d: "M-15 0l-3-17 9 7 9-11 9 11 9-7-3 17Z",
            fill: "#ffd257",
            stroke: "#a8740f",
            strokeWidth: "2.4",
            strokeLinejoin: "round"
          }
        ),
        /* @__PURE__ */ jsx4("circle", { cy: "-6", r: "2.6", fill: accent })
      ] });
    case "cap":
      return /* @__PURE__ */ jsxs4("g", { transform: `translate(50 ${top + 5})${t.flip ? " scale(-1 1)" : ""}`, children: [
        /* @__PURE__ */ jsx4("path", { d: `M${-b} 0C${-b}-25 ${b}-25 ${b} 0Z`, fill: accent, ...edge2 }),
        /* @__PURE__ */ jsx4("path", { d: `M${b - 8}-1q20-3 24 5q-12 2-26 0Z`, fill: accent, ...edge2 })
      ] });
    case "bow":
      return /* @__PURE__ */ jsxs4(
        "g",
        {
          transform: `translate(${t.flip ? 50 - brim * 0.7 : 50 + brim * 0.7} ${top + 4}) rotate(${t.flip ? -20 : 20})`,
          children: [
            /* @__PURE__ */ jsx4("path", { d: "M0 0l-13-8v16ZM0 0l13-8v16Z", fill: accent, ...edge2 }),
            /* @__PURE__ */ jsx4("circle", { r: "3.8", fill: accent, ...edge2, strokeWidth: "2" })
          ]
        }
      );
    case "fringe":
      return /* @__PURE__ */ jsx4(
        "path",
        {
          d: `M${50 - b - 4} ${top + 13}Q${50 - b} ${top - 7} 50 ${top - 5}Q${50 + b} ${top - 7} ${50 + b + 4} ${top + 13}Q${50 + b * 0.5} ${top + 3} ${50 + b * 0.35} ${top + 9}Q50 ${top + 1} ${50 - b * 0.3} ${top + 10}Q${50 - b * 0.7} ${top + 3} ${50 - b - 4} ${top + 13}Z`,
          fill: accent,
          ...edge2
        }
      );
    case "headphones":
      return /* @__PURE__ */ jsxs4("g", { fill: accent, ...edge2, children: [
        /* @__PURE__ */ jsx4("rect", { x: 50 - half - 6, y: eyes - 9, width: "10", height: "20", rx: "5" }),
        /* @__PURE__ */ jsx4("rect", { x: 50 + half - 4, y: eyes - 9, width: "10", height: "20", rx: "5" })
      ] });
    default:
      return null;
  }
}
function Extra({ t, y, mouth }) {
  const { ink, deep, accent } = t.palette;
  const one = t.eyes === "cyclops";
  const x = [50 - t.gap, 50 + t.gap];
  const frame = line(ink, 2.6);
  switch (t.extra) {
    case "round":
    case "specs": {
      if (one) return /* @__PURE__ */ jsx4("circle", { cx: "50", cy: y, r: "19", ...frame });
      const lens = (cx) => t.extra === "round" ? /* @__PURE__ */ jsx4("circle", { cx, cy: y, r: "11.8", ...frame }, cx) : /* @__PURE__ */ jsx4("rect", { x: cx - 11.5, y: y - 9.5, width: "23", height: "19", rx: "3.5", ...frame }, cx);
      return /* @__PURE__ */ jsxs4(Fragment4, { children: [
        x.map(lens),
        /* @__PURE__ */ jsx4("path", { d: `M${x[0] + 11.6} ${y - 1}q${t.gap - 11.6}-4 ${2 * (t.gap - 11.6)} 0`, ...frame })
      ] });
    }
    case "monocle": {
      const cx = one ? 50 : x[t.flip ? 0 : 1];
      const r = one ? 19 : 12.5;
      return /* @__PURE__ */ jsxs4(Fragment4, { children: [
        /* @__PURE__ */ jsx4("circle", { cx, cy: y, r, ...line("#d9a520", 2.8) }),
        /* @__PURE__ */ jsx4(
          "path",
          {
            d: `M${cx + (t.flip ? -r : r)} ${y + 2}q${t.flip ? -3 : 3} 14 ${t.flip ? 2 : -2} 24`,
            ...line("#d9a520", 1.6)
          }
        )
      ] });
    }
    case "moustache":
      return /* @__PURE__ */ jsx4(
        "path",
        {
          d: `M50 ${mouth - 6}q-6-5-12 0q-3 3-7 1q3 8 11 6q6-1 8-5q2 4 8 5q8 2 11-6q-4 2-7-1q-6-5-12 0Z`,
          fill: ink
        }
      );
    case "freckles":
      return /* @__PURE__ */ jsx4("g", { fill: deep, opacity: "0.75", children: [-1, 1].flatMap(
        (side) => [
          [22, 11],
          [17, 14],
          [24, 16]
        ].map(([dx = 0, dy = 0]) => /* @__PURE__ */ jsx4("circle", { cx: 50 + side * dx, cy: y + dy, r: "1.7" }, `${side}${dx}`))
      ) });
    case "blush":
      return /* @__PURE__ */ jsxs4("g", { fill: "#ff5d7a", opacity: "0.45", children: [
        /* @__PURE__ */ jsx4("ellipse", { cx: 50 - t.gap - 8, cy: y + 13, rx: "6", ry: "3.8" }),
        /* @__PURE__ */ jsx4("ellipse", { cx: 50 + t.gap + 8, cy: y + 13, rx: "6", ry: "3.8" })
      ] });
    case "plaster":
      return /* @__PURE__ */ jsxs4("g", { transform: `translate(${t.flip ? 30 : 70} ${y + 16}) rotate(${t.flip ? 32 : -32})`, children: [
        /* @__PURE__ */ jsx4("rect", { x: "-8", y: "-3.6", width: "16", height: "7.2", rx: "3.6", fill: "#f7dcc0", stroke: "#a37a52", strokeWidth: "1.4" }),
        /* @__PURE__ */ jsx4("rect", { x: "-2.6", y: "-2.4", width: "5.2", height: "4.8", fill: "#dcae83" })
      ] });
    case "beard":
      return /* @__PURE__ */ jsx4(
        "path",
        {
          d: `M${50 - 19} ${mouth - 7}q3 3 8 2q11-4 22 0q5 1 8-2q2 21-19 23q-21-2-19-23Z`,
          fill: accent,
          stroke: deep,
          strokeWidth: "2",
          strokeLinejoin: "round"
        }
      );
    default:
      return null;
  }
}
function Token({ state }) {
  const disc = (fill, draw, className) => /* @__PURE__ */ jsx4("g", { transform: "translate(82 81)", children: /* @__PURE__ */ jsxs4("g", { className, children: [
    /* @__PURE__ */ jsx4("circle", { r: "16", fill, stroke: "#fff", strokeWidth: "2.6" }),
    draw
  ] }) });
  const white = line("#fff", 3.4);
  switch (state) {
    case "reading":
      return disc("#3f7fc4", /* @__PURE__ */ jsx4("path", { d: "M0-5q-4-3-9-2v11q5-1 9 2q4-3 9-2V-7q-5-1-9 2Zm0 0v11", ...line("#fff", 2.6) }));
    case "editing":
      return disc(
        "#8a5cc2",
        /* @__PURE__ */ jsx4("path", { d: "M-7 7l1.5-5L4-8 8-4-2 6Z", fill: "#fff", stroke: "#fff", strokeWidth: "1.5", strokeLinejoin: "round" }),
        "csf-scribble"
      );
    case "running":
      return disc("#2f3542", /* @__PURE__ */ jsx4("path", { d: "M-7-5l5 5-5 5M1 6h7", ...line("#7ee2a0", 3.2) }));
    case "building":
      return disc("#d97b29", /* @__PURE__ */ jsx4("path", { d: "M-8-7H5q4 0 4 4H1v11h-5V-3h-4Z", fill: "#fff" }), "csf-hammer");
    case "queued":
      return disc(
        "#7b8494",
        /* @__PURE__ */ jsx4("path", { d: "M-5-8H5M-5 8H5M-4-8q0 5 4 8q4-3 4-8M-4 8q0-5 4-8q4 3 4 8", ...line("#fff", 2.6) })
      );
    case "waiting":
      return disc(
        "#e2a51b",
        /* @__PURE__ */ jsx4("path", { d: "M-4.5-4.500q0-4.5 4.5-4.500t4.5 4q0 3-4.5 5v2M0 7.500v.1", ...white }),
        "csf-pulse"
      );
    case "error":
      return disc("#d63b4f", /* @__PURE__ */ jsx4("path", { d: "M0-8v9M0 7.500v.1", ...line("#fff", 4) }));
    case "paused":
      return disc("#4a9fd8", /* @__PURE__ */ jsx4("path", { d: "M0-9v18M-7.8-4.500l15.6 9M7.8-4.500l-15.6 9", ...line("#fff", 2.8) }));
    case "asleep":
      return /* @__PURE__ */ jsxs4("g", { ...line("currentColor", 3.4), className: "csf-zzz", children: [
        /* @__PURE__ */ jsx4("path", { d: "M76 22h9l-9 11h9" }),
        /* @__PURE__ */ jsx4("path", { d: "M89 7h7l-7 8.500h7", strokeWidth: "2.8" })
      ] });
    case "finished":
      return disc("#6f7785", /* @__PURE__ */ jsx4("path", { d: "M-7 0l5 5.500L7-5.5", ...white }));
    default:
      return null;
  }
}
function Sweat({ x, y }) {
  return /* @__PURE__ */ jsx4("path", { d: `M${x} ${y}q-6 8 0 11q6-3 0-11Z`, fill: "#8fd3ff", stroke: "#3b86b8", strokeWidth: "1.5" });
}
function Frost() {
  return /* @__PURE__ */ jsxs4(Fragment4, { children: [
    /* @__PURE__ */ jsx4("circle", { cx: "50", cy: "54", r: "37", fill: "#bfe6ff", opacity: "0.32" }),
    /* @__PURE__ */ jsx4(
      "path",
      {
        d: "M22 22h56l-5 14-6-9-7 15-8-14-6 11-7-12-7 14-5-10Z",
        fill: "#eaf8ff",
        stroke: "#8fcbee",
        strokeWidth: "1.5",
        strokeLinejoin: "round"
      }
    )
  ] });
}
var LOUD = ["waiting", "error", "paused", "asleep"];
function Face({ seed, look, state, size, label }) {
  const character = characterOf(look);
  const t = traitsOf(seed);
  const { head, deep } = t.palette;
  const shape = SHAPES[t.shape];
  const mood = MOODS[state];
  const cyclops = t.eyes === "cyclops";
  const y = shape.eyes;
  const mouth = y + shape.drop + (cyclops ? 5 : 1);
  const extra = /* @__PURE__ */ jsx4(Extra, { t, y, mouth });
  const underEyes = ["beard", "plaster", "freckles"].includes(t.extra);
  const still = state === "paused" || state === "finished";
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: it has an aria-label when it stands alone, and is hidden otherwise
    /* @__PURE__ */ jsxs4(
      "svg",
      {
        viewBox: "-3 -8 108 108",
        width: size,
        height: size,
        className: `csf csf-${state}${still ? " csf-still" : ""}`,
        style: { "--beat": `-${t.beat}s` },
        ...label ? { role: "img", "aria-label": label } : { "aria-hidden": true },
        children: [
          /* @__PURE__ */ jsx4("g", { className: "csf-body", children: character ? /* @__PURE__ */ jsxs4(Fragment4, { children: [
            character.draw(mood),
            state === "paused" && /* @__PURE__ */ jsx4(Frost, {}),
            state === "error" && /* @__PURE__ */ jsx4(Sweat, { x: 20, y: 40 })
          ] }) : /* @__PURE__ */ jsxs4(Fragment4, { children: [
            /* @__PURE__ */ jsx4(Behind, { t }),
            /* @__PURE__ */ jsx4("path", { d: shape.path, fill: head, stroke: deep, strokeWidth: "2.8", strokeLinejoin: "round" }),
            underEyes && extra,
            /* @__PURE__ */ jsx4(Eyes2, { t, mood, y }),
            /* @__PURE__ */ jsx4(Mouth2, { t, mood, y: mouth }),
            !underEyes && extra,
            /* @__PURE__ */ jsx4(Above, { t }),
            /* @__PURE__ */ jsx4(Brows2, { t, mood, y }),
            state === "paused" && /* @__PURE__ */ jsxs4(Fragment4, { children: [
              /* @__PURE__ */ jsx4("path", { d: shape.path, fill: "#bfe6ff", opacity: "0.55" }),
              /* @__PURE__ */ jsx4(
                "path",
                {
                  d: `M${50 - shape.brim} ${shape.top + 4}h${shape.brim * 2}l-4 13-5-8-5 14-6-13-5 9-5-10-4 7Z`,
                  fill: "#eaf8ff",
                  stroke: "#8fcbee",
                  strokeWidth: "1.5",
                  strokeLinejoin: "round"
                }
              )
            ] }),
            state === "error" && /* @__PURE__ */ jsx4(Sweat, { x: 50 - shape.half + 5, y: y - 12 })
          ] }) }),
          (size >= 40 || LOUD.includes(state)) && /* @__PURE__ */ jsx4(Token, { state })
        ]
      }
    )
  );
}

// src/format.ts
function duration(ms) {
  const minutes = Math.floor(ms / 6e4);
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}
function ago(at, now) {
  if (!at) return "";
  return now - at < 6e4 ? "just now" : `${duration(now - at)} ago`;
}
function age(at, now) {
  if (!at) return "";
  const minutes = Math.max(0, Math.floor((now - at) / 6e4));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  return minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`;
}
var clock = (at) => at ? new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
function dayLabel(at, now) {
  const day = new Date(at ?? "");
  if (Number.isNaN(day.getTime())) return "";
  const today = new Date(now);
  if (day.toDateString() === today.toDateString()) return "Today";
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  const year = day.getFullYear() === today.getFullYear() ? void 0 : "numeric";
  return day.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year });
}
function finishedRange(count, hours, cut) {
  const range = hours === 1 ? "last hour" : `last ${hours} hours`;
  if (cut) return `latest ${count} in the ${range}`;
  return cut === void 0 ? `from the ${range}` : range;
}
var tokens = (n) => n < 1e3 ? String(n) : n < 1e6 ? `${Math.round(n / 1e3)}k` : `${(n / 1e6).toFixed(1)}M`;
var baseName = (path) => path.replace(/\/+$/, "").split("/").pop() || path;
function folderName({ name, cwd }) {
  const folder = cwd ? baseName(cwd) : null;
  return folder === name ? null : folder;
}
var branchName = (branch) => branch === "HEAD" ? "detached" : branch;
function modelName(model) {
  const short = model.replace(/^claude-/, "").replace(/-20\d{6}$/, "");
  return short.replace(/-(\d+)-(\d+)/, " $1.$2").replace(/-(\d+)/, " $1");
}
var toolName = (tool) => tool.split("__").pop() || tool;
function toolServer(tool) {
  const server = /^mcp__(.+?)__/.exec(tool)?.[1];
  return server && !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(server) ? server : null;
}
var target = (what) => /^[~/][^\s]*$/.test(what) ? baseName(what) : what;
var callText = ({ tool, what }) => [toolName(tool), target(what)].filter(Boolean).join(": ");
var GENERIC_WAIT = /^(?:(?:user )?input (?:is )?(?:needed|required)|permission prompt)$/i;
var waitReason = ({ waitingFor }) => waitingFor && !GENERIC_WAIT.test(waitingFor.trim()) ? waitingFor : null;
function activityText(s, now) {
  const { state, activity } = s;
  if (state === "paused") return "Frozen until you resume it";
  if (state === "waiting") {
    const reason = waitReason(s);
    if (reason) return `Needs: ${reason}`;
    if (s.question) return s.question;
    if (activity?.tool === "AskUserQuestion") return "Asked you a question";
    if (activity?.tool === "ExitPlanMode") return "Wants its plan approved";
    if (s.waitingFor?.trim().toLowerCase() !== "permission prompt") return "Needs your input";
    if (!activity?.running || activity.parallel > 1) return "Needs your permission";
    return `Needs permission: ${callText(activity)}`;
  }
  if (state === "error") return s.error ?? "The last request failed";
  if (state === "finished") return s.lastActivity ? `Last active ${ago(s.lastActivity, now)}` : "No longer running";
  if (activity) {
    const text = callText(activity);
    const others = activity.parallel > 1 ? ` (+${activity.parallel - 1} more)` : "";
    return activity.running ? text + others : `Just finished ${text}`;
  }
  if (state === "queued") return "In line for the build slot";
  if (state === "building") return "Holding the build slot";
  if (state === "idle" || state === "asleep")
    return s.lastActivity ? `Quiet for ${duration(now - s.lastActivity)}` : "Quiet";
  return "Between tools";
}
function quipFacts(s, now) {
  const quiet = s.state === "idle" || s.state === "asleep";
  const from = quiet ? s.lastActivity : s.since;
  const timed = from && now - from >= 6e4 && (quiet || !s.activity || s.activity.running);
  const left = s.todos ? s.todos.total - s.todos.done : 0;
  return {
    tool: s.activity?.running ? toolName(s.activity.tool) : null,
    for: timed ? duration(now - from) : null,
    left: left > 1 ? left : null,
    agents: (s.subagents ?? 0) > 1 ? s.subagents : null
  };
}

// src/ui/hooks.ts
import { atom as atom2, host, useValue } from "@hermes/plugin-sdk";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore
} from "react";

// src/clearance.ts
var GAP = 4;
var TOP_PADDING = 6;
var ROW_WIDTH = 140;
function clearance(pane, controls) {
  if (!controls || controls.right <= controls.left || controls.bottom <= controls.top) return null;
  const beside = pane.right <= controls.left || pane.left >= controls.right;
  const apart = pane.top + TOP_PADDING >= controls.bottom || pane.bottom <= controls.top;
  if (beside || apart || pane.right <= pane.left) return null;
  const right = pane.right - controls.left + GAP;
  const height = controls.bottom - pane.top;
  return pane.right - pane.left - right < ROW_WIDTH ? { below: height } : { right, height };
}

// src/ui/hooks.ts
var Now = createContext(0);
var useNow = () => useContext(Now);
function useClock(running) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1e4);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}
var ALWAYS = atom2(true);
var watchPage = (cb) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
function useOnScreen() {
  const pane = useValue(host.paneVisibility?.(PANE) ?? ALWAYS);
  const page = useSyncExternalStore(watchPage, () => document.visibilityState !== "hidden");
  return pane && page;
}
function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
function measureClearance(pane) {
  const controls = document.querySelector("[data-window-controls]");
  if (!controls) return "";
  const box = pane.getBoundingClientRect();
  const clear = clearance(box, controls.getBoundingClientRect());
  if (!clear) return "";
  const zoom = pane.offsetWidth && box.width / pane.offsetWidth || 1;
  return Object.entries(clear).map(([key2, value]) => `${key2}:${Math.ceil(value / zoom)}`).join();
}
function useClearance(ref) {
  const [clear, setClear] = useState("");
  useLayoutEffect(() => {
    if (ref.current) setClear(measureClearance(ref.current));
  });
  useEffect(() => {
    const pane = ref.current;
    if (!pane) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setClear(measureClearance(pane)));
    };
    const size = new ResizeObserver(measure);
    size.observe(pane);
    const marks = new MutationObserver(measure);
    marks.observe(document.documentElement, { attributes: true });
    const events = ["resize", "transitionend", "animationend"];
    for (const name of events) window.addEventListener(name, measure);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      marks.disconnect();
      for (const name of events) window.removeEventListener(name, measure);
    };
  }, [ref]);
  if (!clear) return { className: "" };
  const room = Object.fromEntries(clear.split(",").map((part) => part.split(":")));
  if (room.below) return { className: "", style: { paddingTop: `${room.below}px` } };
  return {
    className: " cs-clear",
    style: { "--cs-clear-right": `${room.right}px`, "--cs-clear-height": `${room.height}px` }
  };
}
function useCharacter(id) {
  const custom = useValue($custom)[id] ?? {};
  const choice = useValue($names)[id];
  return { persona: personaOf(id, custom, choice), custom };
}

// src/ui/bits.tsx
import { jsx as jsx5, jsxs as jsxs5 } from "react/jsx-runtime";
var SHORT = { queued: "Queued", running: "Running", waiting: "Needs you" };
function StateTag({ session, short }) {
  const now = useNow();
  const label = short && SHORT[session.state] || STATE_LABELS[session.state];
  const since = age(session.state === "idle" || session.state === "asleep" ? session.lastActivity : session.since, now);
  return /* @__PURE__ */ jsxs5("span", { className: `cs-state cs-state-${session.state}`, children: [
    /* @__PURE__ */ jsx5("span", { className: "cs-state-label", children: label }),
    since && /* @__PURE__ */ jsx5("span", { className: "cs-age", children: since })
  ] });
}
function Quip({ session, persona }) {
  const now = useNow();
  const { quips } = useValue2($settings);
  if (!quips) return null;
  const line2 = quip(session.id, persona, session.state, quipFacts(session, now), now);
  if (!line2) return null;
  return /* @__PURE__ */ jsx5("span", { className: "cs-quip", title: "Flavour text from this plugin. The session did not say it, and it is never sent.", children: line2 });
}
function MiniFace({ session, size = 28 }) {
  const { persona } = useCharacter(session.id);
  return /* @__PURE__ */ jsx5(Face, { seed: persona.faceSeed, look: persona.look, state: session.state, size });
}
function IconButton(props) {
  return /* @__PURE__ */ jsx5(
    "button",
    {
      type: "button",
      className: "cs-icon",
      title: props.label,
      "aria-label": props.label,
      "aria-pressed": props.pressed,
      disabled: props.disabled,
      onClick: props.onClick,
      children: /* @__PURE__ */ jsx5(Codicon, { name: props.icon, size: 15 })
    }
  );
}
function Chips(props) {
  return /* @__PURE__ */ jsx5("fieldset", { className: "cs-chips", "aria-label": props.label, children: props.options.map((o) => /* @__PURE__ */ jsxs5(
    "button",
    {
      type: "button",
      className: `cs-chip${o.alert ? " cs-chip-alert" : ""}`,
      "aria-pressed": props.value === o.id,
      onClick: () => props.onChange(o.id),
      children: [
        o.label,
        o.count !== void 0 && /* @__PURE__ */ jsx5("span", { className: "cs-count", children: o.count })
      ]
    },
    o.id
  )) });
}
function QuickReplies({ onPick, disabled }) {
  const { quickReplies } = useValue2($settings);
  if (!quickReplies.length) return null;
  return /* @__PURE__ */ jsx5("div", { className: "cs-quick", children: quickReplies.map((text) => /* @__PURE__ */ jsx5(
    "button",
    {
      type: "button",
      className: "cs-chip",
      disabled,
      title: `Put in the message box: ${text}`,
      onClick: () => onPick(text),
      children: text
    },
    text
  )) });
}
var withReply = (draft, reply) => draft.trim() ? `${draft.trimEnd()}
${reply}` : reply;

// src/ui/broadcast.tsx
import { Button as Button3, Codicon as Codicon3, ConfirmDialog as ConfirmDialog2, Textarea as Textarea2, useValue as useValue3 } from "@hermes/plugin-sdk";
import { useState as useState4 } from "react";

// src/ui/detail.tsx
import { Button as Button2, Codicon as Codicon2, ConfirmDialog, host as host2, Input, queryClient, Textarea, useQuery as useQuery2 } from "@hermes/plugin-sdk";
import { useState as useState3 } from "react";

// src/ui/feed.tsx
import { Button, useQuery } from "@hermes/plugin-sdk";
import { Fragment as Fragment6, useEffect as useEffect2, useLayoutEffect as useLayoutEffect2, useRef, useState as useState2 } from "react";

// src/feed.ts
var EMPTY = { events: [], older: null };
var MAX_KEPT = 1200;
var key = (e) => e.ref ?? e.id;
function addNewest(state, page) {
  const known = new Set(state.events.map(key));
  const fresh = page.events.filter((e) => !known.has(key(e)));
  if (state.events.length && fresh.length === 0) return state;
  if (!state.events.length || fresh.length === page.events.length) {
    return { events: page.events, older: page.older ?? null };
  }
  const events = [...state.events, ...fresh];
  if (events.length <= MAX_KEPT) return { events, older: state.older };
  const kept = events.slice(-MAX_KEPT);
  const start = Number(kept[0]?.ref?.split(".")[0]);
  return Number.isFinite(start) ? { events: kept.filter((e) => !e.ref?.startsWith(`${start}.`)), older: nextStart(kept, start) } : { events: kept, older: null };
}
function nextStart(events, after) {
  for (const e of events) {
    const start = Number(e.ref?.split(".")[0]);
    if (start > after) return start;
  }
  return null;
}
function addOlder(state, page) {
  const known = new Set(state.events.map(key));
  return { events: [...page.events.filter((e) => !known.has(key(e))), ...state.events], older: page.older ?? null };
}
function toolCall({ text, tool, summary }) {
  if (tool) return { name: tool, summary: summary ?? "" };
  const [name = "", ...rest2] = (text ?? "").split("  ");
  return { name, summary: rest2.join("  ") };
}
var FILTERS = ["all", "text", "tools", "messages"];
function matches(filter, { kind }) {
  if (filter === "all") return true;
  if (filter === "text") return kind === "text" || kind === "error";
  if (filter === "tools") return kind === "tool";
  return kind === "note" || kind === "prompt";
}

// src/ui/markdown.tsx
import { createElement, Fragment as Fragment5, memo } from "react";
import { jsx as jsx6, jsxs as jsxs6 } from "react/jsx-runtime";
var MAX_DEPTH = 6;
var keyed = (nodes) => (
  // biome-ignore lint/suspicious/noArrayIndexKey: see above
  nodes.map((node, i) => typeof node === "string" ? node : /* @__PURE__ */ jsx6(Fragment5, { children: node }, i))
);
var PLAIN = /[^\\`*_![h]+/y;
var URL_TEXT = /https?:\/\/[^\s<>*`|\])]+/y;
var LINK = /\[((?:[^[\]\\\n]|\\.)+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*(?:[ \t]+"[^"\n]*")?)\)/y;
var ESCAPED = /[*_`|[\]#]/;
var STICKS = /[\p{L}\p{N}_/]/u;
var matchAt = (pattern, text, at) => {
  pattern.lastIndex = at;
  return pattern.exec(text);
};
function runLength(text, at) {
  let end = at + 1;
  while (text[end] === text[at]) end++;
  return end - at;
}
function codeEnd(text, from, run, unclosed) {
  const mark = "`".repeat(run);
  if (unclosed.has(mark)) return -1;
  for (let at = text.indexOf("`", from); at >= 0; ) {
    const length = runLength(text, at);
    if (length === run) return at;
    at = text.indexOf("`", at + length);
  }
  unclosed.add(mark);
  return -1;
}
function markEnd(text, from, mark, unclosed) {
  if (unclosed.has(mark)) return -1;
  for (let at = from; at < text.length; ) {
    if (text[at] === "\\") at += 2;
    else if (text[at] === "`") {
      const run = runLength(text, at);
      const end = codeEnd(text, at + run, run, unclosed);
      at = (end < 0 ? at : end) + run;
    } else if (text[at] === mark[0]) {
      const run = runLength(text, at);
      const after = text[at + run];
      const fits = run === mark.length || run === 3 && mark.length < 3;
      const ends = at > from && !/\s/.test(text[at - 1]);
      if (fits && ends && (mark === "**" || !after || !STICKS.test(after))) return at + run - mark.length;
      at += run;
    } else at++;
  }
  unclosed.add(mark);
  return -1;
}
function inline(text, depth = 0) {
  if (depth > MAX_DEPTH) return [text];
  const out = [];
  const unclosed = /* @__PURE__ */ new Set();
  let plain = "";
  const add = (node) => {
    if (plain) out.push(plain);
    plain = "";
    if (node) out.push(node);
  };
  for (let at = 0; at < text.length; ) {
    const char = text[at];
    const before = text[at - 1];
    let taken = matchAt(PLAIN, text, at)?.[0] ?? "";
    if (taken) plain += taken;
    else if (char === "\\" && ESCAPED.test(text[at + 1] ?? "")) {
      taken = text.slice(at, at + 2);
      plain += taken[1];
    } else if (char === "`") {
      const run = runLength(text, at);
      const end = codeEnd(text, at + run, run, unclosed);
      taken = text.slice(at, (end < 0 ? at : end) + run);
      if (end < 0) plain += taken;
      else {
        const code = text.slice(at + run, end);
        const padded = code.startsWith(" ") && code.endsWith(" ") && /[^ ]/.test(code);
        add(/* @__PURE__ */ jsx6("code", { children: padded ? code.slice(1, -1) : code }));
      }
    } else if (char === "*" || char === "_") {
      const run = runLength(text, at);
      const next = text[at + run];
      const opens = run <= 3 && next && !/\s/.test(next) && !(before && STICKS.test(before));
      const end = opens ? markEnd(text, at + run, char.repeat(run), unclosed) : -1;
      const inside = text.slice(at + run, end);
      if (end < 0 || char === "_" && run > 1 && /^\w+$/.test(inside)) {
        taken = text.slice(at, at + run);
        plain += taken;
      } else {
        taken = text.slice(at, end + run);
        const children = keyed(inline(inside, depth + 1));
        if (run === 1) add(/* @__PURE__ */ jsx6("em", { children }));
        else if (run === 2) add(/* @__PURE__ */ jsx6("strong", { children }));
        else
          add(
            /* @__PURE__ */ jsx6("strong", { children: /* @__PURE__ */ jsx6("em", { children }) })
          );
      }
    } else if (char === "[" || char === "!" && text[at + 1] === "[") {
      const image = char === "!";
      const link = matchAt(LINK, text, image ? at + 1 : at);
      const [whole = "", label = "", url = ""] = link ?? [];
      taken = (image ? "!" : "") + (whole || "[");
      if (image || !url) plain += taken;
      else if (label === url) plain += url;
      else {
        for (const node of inline(label, depth + 1)) add(node);
        plain = ` (${url})`;
      }
    } else {
      taken = (!before || !/\w/.test(before) ? matchAt(URL_TEXT, text, at)?.[0] : "") || char;
      plain += taken;
    }
    at += taken.length;
  }
  add();
  return out;
}
var FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
var HEADING = /^ {0,3}(#{1,6})[ \t]+(\S.*)$/;
var RULE = /^ {0,3}-{3,}\s*$/;
var ITEM = /^(\s*)([-*+]|\d{1,9}[.)])([ \t]+)(\S.*)$/;
function fenceOf(line2) {
  const [, mark, language = ""] = FENCE.exec(line2) ?? [];
  return mark && !language.includes("`") ? { mark, language: language.trim() } : null;
}
var isBlank = (line2) => !line2?.trim();
var columns = (space) => space.replaceAll("	", "    ").length;
var indentOf = (line2) => columns(/^\s*/.exec(line2)?.[0] ?? "");
function dedent(line2, count) {
  let at = 0;
  for (let left = count; left > 0 && /[ \t]/.test(line2[at] ?? ""); at++) left -= line2[at] === "	" ? 4 : 1;
  return line2.slice(at);
}
function itemOf(line2) {
  const found2 = ITEM.exec(line2 ?? "");
  if (!found2) return null;
  const [, space = "", marker = "", gap = "", text = ""] = found2;
  const indent = columns(space);
  return {
    indent,
    number: /\d/.test(marker) ? Number.parseInt(marker, 10) : null,
    column: indent + marker.length + (gap.length > 4 ? 1 : columns(gap)),
    text
  };
}
function cellsOf(line2) {
  const row = line2.trim();
  const cells = [""];
  const unclosed = /* @__PURE__ */ new Set();
  for (let at = row.startsWith("|") ? 1 : 0; at < row.length; ) {
    let taken = row[at];
    if (taken === "\\" && row[at + 1] === "|") taken = "\\|";
    else if (taken === "`") {
      const run = runLength(row, at);
      const end = codeEnd(row, at + run, run, unclosed);
      taken = row.slice(at, (end < 0 ? at : end) + run);
    }
    if (taken === "|") cells.push("");
    else cells[cells.length - 1] += taken.replaceAll("\\|", "|");
    at += taken.length;
  }
  if (cells.length > 1 && row.endsWith("|") && !cells.at(-1)) cells.pop();
  return cells.map((cell) => cell.trim());
}
function isTable(lines, at) {
  const [head = "", rule = ""] = [lines[at], lines[at + 1]];
  if (!head.includes("|") || !/^[\s|:-]+$/.test(rule) || !rule.includes("|") || !rule.includes("-")) return false;
  const marks = cellsOf(rule);
  return marks.every((mark) => /^:?-+:?$/.test(mark)) && marks.length === cellsOf(head).length;
}
function interrupts(lines, at) {
  const line2 = lines[at];
  const item = itemOf(line2);
  if (item) return item.number === null || item.number === 1;
  return fenceOf(line2) !== null || HEADING.test(line2) || RULE.test(line2) || isTable(lines, at);
}
function Table({ rows }) {
  const [head, ...body] = rows.map((row) => row.map((cell) => inline(cell)));
  const cells = (row, Cell) => keyed(row.map((cell) => createElement(Cell, null, keyed(cell))));
  return /* @__PURE__ */ jsx6("div", { className: "cs-table", children: /* @__PURE__ */ jsxs6("table", { children: [
    /* @__PURE__ */ jsx6("thead", { children: /* @__PURE__ */ jsx6("tr", { children: cells(head ?? [], "th") }) }),
    /* @__PURE__ */ jsx6("tbody", { children: keyed(body.map((row) => createElement("tr", null, cells(row, "td")))) })
  ] }) });
}
function list(lines, at, first, depth) {
  const items = [];
  let next = at;
  for (let item = first; item; ) {
    const body = [item.text];
    next++;
    while (next < lines.length) {
      let filled2 = next;
      while (filled2 < lines.length && isBlank(lines[filled2])) filled2++;
      const line2 = lines[filled2];
      if (line2 === void 0) break;
      const inside = indentOf(line2) >= item.indent + 2;
      if (!inside && (filled2 > next || interrupts(lines, filled2) || itemOf(line2))) break;
      while (next < filled2) body.push(lines[next++]);
      body.push(dedent(line2, item.column));
      next++;
    }
    const content = keyed(blocks(body, depth + 1, true));
    items.push(item.number === null ? /* @__PURE__ */ jsx6("li", { children: content }) : /* @__PURE__ */ jsx6("li", { value: item.number, children: content }));
    let filled = next;
    while (filled < lines.length && isBlank(lines[filled])) filled++;
    const following = itemOf(lines[filled]);
    const sameList = following && following.number === null === (first.number === null) && Math.abs(following.indent - first.indent) <= 1;
    item = sameList ? following : null;
    if (sameList) next = filled;
  }
  const children = keyed(items);
  return { node: first.number === null ? /* @__PURE__ */ jsx6("ul", { children }) : /* @__PURE__ */ jsx6("ol", { children }), next };
}
function blocks(lines, depth = 0, tight = false) {
  let out = [];
  if (depth > MAX_DEPTH) {
    out.push(/* @__PURE__ */ jsx6("p", { children: lines.join("\n") }));
    return out;
  }
  for (let at = 0; at < lines.length; ) {
    const line2 = lines[at];
    if (isBlank(line2)) {
      at++;
      continue;
    }
    const fence = fenceOf(line2);
    if (fence) {
      const { mark, language } = fence;
      const closing = new RegExp(`^\\s*\\${mark[0]}{${mark.length},}\\s*$`);
      let end = at + 1;
      while (end < lines.length && !closing.test(lines[end])) end++;
      if (end === lines.length) {
        out.push(/* @__PURE__ */ jsx6("p", { children: lines.slice(at).join("\n") }));
        break;
      }
      const indent = indentOf(line2);
      const code = lines.slice(at + 1, end).map((l) => dedent(l, indent));
      out.push(
        /* @__PURE__ */ jsx6("pre", { "data-language": language || void 0, children: /* @__PURE__ */ jsx6("code", { children: code.join("\n") }) })
      );
      at = end + 1;
      continue;
    }
    const heading = HEADING.exec(line2);
    if (heading) {
      const Tag = heading[1] && heading[1].length < 3 ? "h3" : "h4";
      out.push(/* @__PURE__ */ jsx6(Tag, { children: keyed(inline(heading[2] ?? "")) }));
      at++;
      continue;
    }
    if (RULE.test(line2)) {
      out.push(/* @__PURE__ */ jsx6("hr", {}));
      at++;
      continue;
    }
    if (isTable(lines, at)) {
      const rows = [cellsOf(line2)];
      for (at += 2; at < lines.length && lines[at]?.includes("|"); at++) rows.push(cellsOf(lines[at]));
      out.push(/* @__PURE__ */ jsx6(Table, { rows }));
      continue;
    }
    const item = itemOf(line2);
    if (item) {
      const { node, next } = list(lines, at, item, depth);
      out.push(node);
      at = next;
      continue;
    }
    const start = at++;
    while (at < lines.length && !isBlank(lines[at]) && !interrupts(lines, at)) at++;
    const text = inline(lines.slice(start, at).join("\n"));
    if (tight && !out.length) out = text;
    else out.push(/* @__PURE__ */ jsx6("p", { children: keyed(text) }));
  }
  return out;
}
var Markdown = memo(function Markdown2({ text, className = "" }) {
  return /* @__PURE__ */ jsx6("div", { className: `cs-md ${className}`, children: keyed(blocks(text.split(/\r?\n/))) });
});

// src/ui/feed.tsx
import { Fragment as Fragment7, jsx as jsx7, jsxs as jsxs7 } from "react/jsx-runtime";
var KIND_LABELS = {
  text: "Claude",
  tool: "Tool",
  note: "Message received",
  prompt: "Prompt",
  error: "Error"
};
function ToolLine({ event }) {
  const { name, summary } = toolCall(event);
  const server = toolServer(name);
  return /* @__PURE__ */ jsxs7(Fragment7, { children: [
    /* @__PURE__ */ jsx7("span", { className: "cs-tool", title: name, children: toolName(name) }),
    server && /* @__PURE__ */ jsxs7("span", { className: "cs-server", children: [
      " ",
      server
    ] }),
    summary && ` ${summary}`
  ] });
}
var toolInput = (event, full) => {
  const { name } = toolCall(event);
  return full.startsWith(`${name}
`) ? full.slice(name.length + 1) : full;
};
var isLong = (text) => text.length > 420 || text.split("\n").length > 8;
function Entry({ sessionId, event }) {
  const [open, setOpen] = useState2(false);
  const [full, setFull] = useState2(null);
  const [problem, setProblem] = useState2(null);
  const { kind, ref } = event;
  const fetchable = Boolean(event.more && ref);
  const expandable = fetchable || isLong(event.text ?? "");
  const toggle = async () => {
    setOpen(!open);
    if (open || !fetchable || full || !ref) return;
    try {
      setFull(await backend.entry(sessionId, ref));
      setProblem(null);
    } catch (error) {
      setProblem(errorText(error));
    }
  };
  return /* @__PURE__ */ jsxs7("div", { className: `cs-entry cs-entry-${kind}`, children: [
    /* @__PURE__ */ jsx7("span", { className: "cs-time", children: clock(event.at) }),
    /* @__PURE__ */ jsxs7("div", { className: "cs-entry-body", children: [
      kind !== "text" && kind !== "tool" && /* @__PURE__ */ jsx7("span", { className: "cs-kind", children: KIND_LABELS[kind] }),
      kind === "tool" ? /* @__PURE__ */ jsxs7(Fragment7, { children: [
        /* @__PURE__ */ jsx7("div", { className: `cs-text${open ? "" : " cs-clamp"}`, children: /* @__PURE__ */ jsx7(ToolLine, { event }) }),
        open && full && /* @__PURE__ */ jsx7("div", { className: "cs-text cs-input", children: toolInput(event, full.text) })
      ] }) : kind === "text" ? /* @__PURE__ */ jsx7(
        Markdown,
        {
          className: `cs-text${expandable && !open ? " cs-clamp" : ""}`,
          text: open && full ? full.text : event.text
        }
      ) : /* @__PURE__ */ jsx7("div", { className: `cs-text${open ? "" : " cs-clamp"}`, children: open && full ? full.text : event.text }),
      open && full?.truncated && /* @__PURE__ */ jsx7("span", { className: "cs-kind", children: "Cut here: the entry is longer than this view allows." }),
      open && problem && /* @__PURE__ */ jsx7("span", { className: "cs-problem", children: problem }),
      expandable && /* @__PURE__ */ jsx7("button", { type: "button", className: "cs-more", "aria-expanded": open, onClick: () => void toggle(), children: open ? "Show less" : kind === "tool" ? "Input" : "Show all" })
    ] })
  ] });
}
function Feed({ sessionId, live }) {
  const box = useRef(null);
  const follow = useRef(true);
  const heightBefore = useRef(null);
  const [feed, setFeed] = useState2(EMPTY);
  const [filter, setFilter] = useState2("all");
  const [loading, setLoading] = useState2(false);
  const [problem, setProblem] = useState2(null);
  const { data, error, isLoading } = useQuery({
    queryKey: [ID, "events", sessionId],
    queryFn: () => backend.events(sessionId),
    refetchInterval: live ? 3e3 : false,
    retry: false,
    staleTime: 0
  });
  useEffect2(() => {
    if (data) setFeed((old) => addNewest(old, data));
  }, [data]);
  const now = useNow();
  const shown = feed.events.filter((e) => matches(filter, e));
  const first = shown[0]?.id;
  const last = shown.at(-1)?.id;
  useLayoutEffect2(() => {
    const el = box.current;
    if (!el) return;
    if (heightBefore.current !== null) {
      el.scrollTop += el.scrollHeight - heightBefore.current;
      heightBefore.current = null;
    } else if (follow.current) el.scrollTop = el.scrollHeight;
  }, [first, last]);
  let day = "Today";
  const loadOlder = async () => {
    if (feed.older === null) return;
    setLoading(true);
    try {
      const page = await backend.events(sessionId, feed.older);
      heightBefore.current = box.current?.scrollHeight ?? null;
      follow.current = false;
      setFeed((old) => addOlder(old, page));
      setProblem(null);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setLoading(false);
    }
  };
  return /* @__PURE__ */ jsxs7(Fragment7, { children: [
    /* @__PURE__ */ jsx7("div", { className: "cs-feed-bar", children: /* @__PURE__ */ jsx7(
      Chips,
      {
        label: "Filter the feed",
        options: FILTERS.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) })),
        value: filter,
        onChange: setFilter
      }
    ) }),
    /* @__PURE__ */ jsxs7(
      "div",
      {
        ref: box,
        className: "cs-feed",
        onScroll: (e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        },
        children: [
          feed.older !== null && /* @__PURE__ */ jsx7(Button, { variant: "ghost", size: "xs", loading, onClick: () => void loadOlder(), children: "Load older" }),
          problem && /* @__PURE__ */ jsx7("p", { className: "cs-problem", children: problem }),
          Boolean(error) && /* @__PURE__ */ jsx7("p", { className: "cs-problem", children: errorText(error) }),
          !error && !shown.length && /* @__PURE__ */ jsx7("p", { className: "cs-hint", children: isLoading ? "Loading…" : feed.events.length ? "Nothing of this kind in what is loaded." : "Nothing yet." }),
          shown.map((event) => {
            const label = dayLabel(event.at, now);
            const changed = label && label !== day;
            if (changed) day = label;
            return /* @__PURE__ */ jsxs7(Fragment6, { children: [
              changed && /* @__PURE__ */ jsx7("p", { className: "cs-day", children: label }),
              /* @__PURE__ */ jsx7(Entry, { sessionId, event })
            ] }, event.ref ?? event.id);
          })
        ]
      }
    )
  ] });
}

// src/ui/detail.tsx
import { Fragment as Fragment8, jsx as jsx8, jsxs as jsxs8 } from "react/jsx-runtime";
function onSubmitEnter(e, submit) {
  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    submit();
  }
}
function PauseButton({ session }) {
  const [asking, setAsking] = useState3(false);
  const [working, setWorking] = useState3(false);
  const paused = session.state === "paused";
  if (!session.canPause) {
    return /* @__PURE__ */ jsx8(
      "span",
      {
        className: "cs-hint",
        title: "It shares a process group with another app, so pausing it would freeze that app too.",
        children: "Can't be paused"
      }
    );
  }
  const run = async () => {
    setWorking(true);
    try {
      await (paused ? backend.resume(session.id) : backend.pause(session.id));
    } catch (error) {
      host2.notifyError(error, paused ? "Could not resume" : "Could not pause");
    } finally {
      await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
      setWorking(false);
    }
  };
  const holdsSlot = session.build === "building";
  const building = holdsSlot || session.state === "building";
  return /* @__PURE__ */ jsxs8(Fragment8, { children: [
    /* @__PURE__ */ jsxs8(
      Button2,
      {
        size: "xs",
        variant: "secondary",
        loading: working,
        onClick: () => building && !paused ? setAsking(true) : void run(),
        children: [
          /* @__PURE__ */ jsx8(Codicon2, { name: paused ? "debug-continue" : "debug-pause" }),
          paused ? "Resume" : "Pause"
        ]
      }
    ),
    /* @__PURE__ */ jsx8(
      ConfirmDialog,
      {
        open: asking,
        onClose: () => setAsking(false),
        onConfirm: run,
        dismissOnConfirm: true,
        title: `Pause ${session.name}?`,
        description: holdsSlot ? "It is using the shared build slot. Every queued session will wait until you resume it." : "It is in the middle of a build. The build stops where it is until you resume it.",
        confirmLabel: "Pause"
      }
    )
  ] });
}
var drafts = /* @__PURE__ */ new Map();
function Composer({ session, name }) {
  const [text, setText] = useState3(() => drafts.get(session.id) ?? "");
  const [sending, setSending] = useState3(false);
  const blocked = session.state === "paused" ? "Resume the session to send a message" : session.canMessage ? null : "This session has no inbox";
  const change = (value) => {
    setText(value);
    if (value) drafts.set(session.id, value);
    else drafts.delete(session.id);
  };
  const send = async () => {
    const message = text.trim();
    if (!message || sending || blocked) return;
    setSending(true);
    try {
      await backend.message(session.id, message);
      change("");
      host2.notify({ kind: "success", message: `Sent to ${session.name}. Claude reads it after its current step.` });
    } catch (error) {
      host2.notifyError(error, "Message not sent");
    } finally {
      setSending(false);
    }
  };
  return /* @__PURE__ */ jsxs8("div", { className: "cs-composer", children: [
    /* @__PURE__ */ jsx8(QuickReplies, { disabled: Boolean(blocked) || sending, onPick: (reply) => change(withReply(text, reply)) }),
    /* @__PURE__ */ jsxs8("div", { className: "cs-composer-row", children: [
      /* @__PURE__ */ jsx8(
        Textarea,
        {
          className: "cs-textarea",
          "aria-label": `Message ${session.name}`,
          disabled: Boolean(blocked),
          readOnly: sending,
          maxLength: 8e3,
          rows: 2,
          value: text,
          placeholder: blocked ?? `Message ${name} (${session.name})`,
          onChange: (e) => change(e.target.value),
          onKeyDown: (e) => onSubmitEnter(e, () => void send())
        }
      ),
      /* @__PURE__ */ jsx8(Button2, { size: "sm", disabled: Boolean(blocked) || !text.trim(), loading: sending, onClick: () => void send(), children: "Send" })
    ] })
  ] });
}
function AskingBlock({ asking }) {
  const plan = asking.kind === "plan";
  return /* @__PURE__ */ jsxs8("section", { className: "cs-asking", "aria-label": plan ? "Plan to approve" : "Question for you", children: [
    plan ? /* @__PURE__ */ jsx8("p", { className: "cs-plan", children: asking.plan }) : asking.questions.map((q, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: questions have no ID and never reorder
      /* @__PURE__ */ jsxs8("div", { children: [
        q.header && /* @__PURE__ */ jsx8("span", { className: "cs-kind", children: q.header }),
        /* @__PURE__ */ jsx8("p", { className: "cs-question", children: q.question }),
        /* @__PURE__ */ jsx8("ul", { children: q.options.map((o, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: neither do their options
          /* @__PURE__ */ jsxs8("li", { children: [
            o.label,
            o.description && /* @__PURE__ */ jsx8("span", { children: o.description })
          ] }, n)
        )) }),
        q.multiSelect && /* @__PURE__ */ jsx8("span", { className: "cs-kind", children: "More than one can be chosen." })
      ] }, i)
    )),
    /* @__PURE__ */ jsxs8("p", { className: "cs-hint", children: [
      plan ? "Approved" : "Answered",
      " in the session itself, not from here."
    ] })
  ] });
}
function CharacterEditor({
  id,
  persona,
  custom,
  onDone
}) {
  const [name, setName] = useState3(persona.name);
  const save = () => {
    const wanted = name.trim().slice(0, 40);
    if (wanted && wanted !== persona.name) setCustom(id, { name: wanted });
    onDone();
  };
  return /* @__PURE__ */ jsxs8("div", { className: "cs-editor", children: [
    /* @__PURE__ */ jsxs8("label", { htmlFor: "cs-name", children: [
      /* @__PURE__ */ jsx8("span", { children: "Name" }),
      /* @__PURE__ */ jsx8(
        Input,
        {
          id: "cs-name",
          value: name,
          maxLength: 40,
          onChange: (e) => setName(e.target.value),
          onKeyDown: (e) => onSubmitEnter(e, save)
        }
      )
    ] }),
    /* @__PURE__ */ jsxs8("label", { children: [
      /* @__PURE__ */ jsx8("span", { children: "Look" }),
      /* @__PURE__ */ jsxs8(
        "select",
        {
          id: "cs-look",
          value: persona.look ?? "",
          onChange: (e) => setCustom(id, { look: e.target.value || void 0 }),
          children: [
            /* @__PURE__ */ jsx8("option", { value: "", children: "Generated face" }),
            ROSTER.map((c) => /* @__PURE__ */ jsxs8("option", { value: c.id, children: [
              c.name,
              ", ",
              c.role.toLowerCase()
            ] }, c.id))
          ]
        }
      )
    ] }),
    /* @__PURE__ */ jsxs8("label", { children: [
      /* @__PURE__ */ jsx8("span", { children: "Temperament" }),
      /* @__PURE__ */ jsx8("select", { value: persona.archetype.id, onChange: (e) => setCustom(id, { archetype: e.target.value }), children: ARCHETYPES.map((a) => /* @__PURE__ */ jsx8("option", { value: a.id, children: a.name }, a.id)) })
    ] }),
    /* @__PURE__ */ jsxs8("div", { className: "cs-actions", children: [
      /* @__PURE__ */ jsxs8(
        Button2,
        {
          size: "xs",
          variant: "secondary",
          onClick: () => setCustom(id, { face: (custom.face ?? 0) + 1, look: void 0 }),
          children: [
            /* @__PURE__ */ jsx8(Codicon2, { name: "refresh" }),
            " New face"
          ]
        }
      ),
      /* @__PURE__ */ jsx8(
        Button2,
        {
          size: "xs",
          variant: "ghost",
          onClick: () => {
            setCustom(id, null);
            onDone();
          },
          children: "Reset"
        }
      ),
      /* @__PURE__ */ jsx8(Button2, { size: "xs", onClick: save, children: "Done" })
    ] }),
    /* @__PURE__ */ jsx8("p", { className: "cs-hint", children: "Only this pane knows about it. The real session keeps its own name." })
  ] });
}
function Facts({ session, detail }) {
  const now = useNow();
  const done = session.state === "finished";
  const facts = [
    ["Model", session.model && modelName(session.model), session.model ?? void 0],
    [
      "Branch",
      branchName(session.branch),
      session.branch === "HEAD" ? "Detached HEAD: a commit is checked out directly, so the session is not on a branch." : session.branch ?? void 0
    ],
    [
      done ? "Ran for" : "Running for",
      session.startedAt && duration((done && session.lastActivity ? session.lastActivity : now) - session.startedAt),
      session.startedAt ? `Since ${new Date(session.startedAt).toLocaleString()}` : void 0
    ],
    [
      "Context",
      session.contextTokens && `${tokens(session.contextTokens)} tokens`,
      "Tokens sent with the latest request"
    ],
    ["Last prompt", !done && detail?.promptAt && ago(detail.promptAt, now)],
    ["Claude Code", detail?.version]
  ];
  return /* @__PURE__ */ jsx8("dl", { className: "cs-facts", children: facts.map(
    ([label, value, title]) => value && /* @__PURE__ */ jsxs8("div", { title, children: [
      /* @__PURE__ */ jsx8("dt", { children: label }),
      /* @__PURE__ */ jsx8("dd", { children: value })
    ] }, label)
  ) });
}
var TODO_ICONS = { completed: "pass-filled", in_progress: "play-circle", pending: "circle-large-outline" };
function Tasks({ detail }) {
  if (!detail?.todos.length) return /* @__PURE__ */ jsx8("p", { className: "cs-hint cs-pad", children: "No to-do list for this session." });
  return /* @__PURE__ */ jsx8("ul", { className: "cs-todos", children: detail.todos.map((todo, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: to-dos have no ID and never reorder
    /* @__PURE__ */ jsxs8("li", { className: `cs-todo cs-todo-${todo.status}`, children: [
      /* @__PURE__ */ jsx8(Codicon2, { name: TODO_ICONS[todo.status], size: 13 }),
      /* @__PURE__ */ jsx8("span", { children: todo.status === "in_progress" && todo.active ? todo.active : todo.text })
    ] }, i)
  )) });
}
function CrewMember({ agent }) {
  const now = useNow();
  return /* @__PURE__ */ jsxs8("li", { className: `cs-agent${agent.running ? "" : " cs-agent-done"}`, children: [
    /* @__PURE__ */ jsx8("span", { className: "cs-agent-face", children: /* @__PURE__ */ jsx8(Face, { seed: agent.id, state: agent.state, size: agent.running ? 40 : 28 }) }),
    /* @__PURE__ */ jsxs8("div", { className: "cs-agent-text", children: [
      /* @__PURE__ */ jsx8("strong", { children: agent.description || agent.type }),
      /* @__PURE__ */ jsxs8("span", { children: [
        agent.type,
        agent.model ? ` · ${modelName(agent.model)}` : "",
        " ·",
        " ",
        agent.running ? STATE_LABELS[agent.state] : `ended ${ago(agent.lastActivity, now)}`
      ] }),
      agent.running && /* @__PURE__ */ jsx8("span", { children: activityText(agent, now) })
    ] })
  ] });
}
function Crew({ detail }) {
  if (!detail?.subagents.length) return /* @__PURE__ */ jsx8("p", { className: "cs-hint cs-pad", children: "No subagents in this session." });
  return /* @__PURE__ */ jsx8("ul", { className: "cs-crew", children: [...detail.subagents].sort((a, b) => Number(b.running) - Number(a.running)).map((agent) => /* @__PURE__ */ jsx8(CrewMember, { agent }, agent.id)) });
}
function Detail(props) {
  const { session, live } = props;
  const now = useNow();
  const { persona, custom } = useCharacter(session.id);
  const [editing, setEditing] = useState3(false);
  const [tab, setTab] = useState3("feed");
  const finished = session.state === "finished";
  const { data: detail, error } = useQuery2({
    queryKey: [ID, "detail", session.id],
    queryFn: () => backend.detail(session.id),
    refetchInterval: live && !finished ? 5e3 : false,
    retry: false,
    staleTime: 0
  });
  const copy = async (text, what) => {
    const ok = await props.copy(text);
    host2.notify(
      ok ? { kind: "success", message: `Copied ${what}.` } : { kind: "error", message: "The clipboard is not available." }
    );
  };
  const asking = session.state === "waiting" && detail?.asking || null;
  const todos = detail?.todos ?? [];
  const working = detail?.subagents.filter((a) => a.running).length ?? 0;
  const tabs = [
    { id: "feed", label: "Feed" },
    {
      id: "tasks",
      label: todos.length ? `Tasks ${todos.filter((t) => t.status === "completed").length}/${todos.length}` : "Tasks"
    },
    {
      id: "crew",
      label: detail?.subagents.length ? `Subagents ${working ? `${working} busy` : detail.subagents.length}` : "Subagents"
    }
  ];
  return /* @__PURE__ */ jsxs8("div", { className: `cs-detail cs-is-${session.state}`, children: [
    /* @__PURE__ */ jsxs8("header", { className: "cs-hero", children: [
      /* @__PURE__ */ jsxs8("div", { className: "cs-hero-bar", children: [
        /* @__PURE__ */ jsx8(IconButton, { icon: "arrow-left", label: "Back to everyone", onClick: props.onBack }),
        /* @__PURE__ */ jsx8(StateTag, { session }),
        /* @__PURE__ */ jsx8("span", { className: "cs-gap" }),
        /* @__PURE__ */ jsx8(
          IconButton,
          {
            icon: custom.pinned ? "pinned" : "pin",
            label: custom.pinned ? "Unpin" : "Pin to the top",
            pressed: Boolean(custom.pinned),
            onClick: () => setCustom(session.id, { pinned: !custom.pinned })
          }
        ),
        /* @__PURE__ */ jsx8(
          IconButton,
          {
            icon: "edit",
            label: "Change name, face or temperament",
            pressed: editing,
            onClick: () => setEditing(!editing)
          }
        )
      ] }),
      /* @__PURE__ */ jsxs8("div", { className: "cs-hero-body", children: [
        /* @__PURE__ */ jsxs8("div", { className: "cs-hero-main", children: [
          /* @__PURE__ */ jsx8(
            Face,
            {
              seed: persona.faceSeed,
              look: persona.look,
              state: session.state,
              size: 104,
              label: `${persona.name}, ${STATE_LABELS[session.state].toLowerCase()}`
            }
          ),
          /* @__PURE__ */ jsxs8("div", { className: "cs-hero-text", children: [
            /* @__PURE__ */ jsx8("h2", { children: persona.name }),
            /* @__PURE__ */ jsx8("span", { className: "cs-role", title: persona.archetype.temperament, children: persona.archetype.name }),
            /* @__PURE__ */ jsx8("span", { className: "cs-real", children: session.name }),
            /* @__PURE__ */ jsx8("span", { className: "cs-path", title: session.cwd ?? void 0, children: session.cwd ?? "Unknown folder" })
          ] })
        ] }),
        asking && /* @__PURE__ */ jsx8(AskingBlock, { asking }),
        /* @__PURE__ */ jsx8(Quip, { session, persona }),
        (!asking || waitReason(session)) && /* @__PURE__ */ jsx8("p", { className: "cs-now", children: activityText(session, now) }),
        finished && session.error && /* @__PURE__ */ jsxs8("p", { className: "cs-problem", children: [
          "Its last request failed: ",
          session.error
        ] }),
        editing && /* @__PURE__ */ jsx8(CharacterEditor, { id: session.id, persona, custom, onDone: () => setEditing(false) }),
        /* @__PURE__ */ jsx8(Facts, { session, detail }),
        Boolean(error) && /* @__PURE__ */ jsx8("p", { className: "cs-problem", children: errorText(error) }),
        /* @__PURE__ */ jsxs8("div", { className: "cs-actions", children: [
          !finished && /* @__PURE__ */ jsx8(PauseButton, { session }),
          /* @__PURE__ */ jsxs8(Button2, { size: "xs", variant: "ghost", onClick: () => void copy(session.id, "the session ID"), children: [
            /* @__PURE__ */ jsx8(Codicon2, { name: "copy" }),
            " Copy ID"
          ] }),
          finished && /* @__PURE__ */ jsxs8(
            Button2,
            {
              size: "xs",
              variant: "ghost",
              title: session.cwd ? `Run it in ${session.cwd}` : void 0,
              onClick: () => void copy(`claude --resume ${session.id}`, "the resume command"),
              children: [
                /* @__PURE__ */ jsx8(Codicon2, { name: "terminal" }),
                " Copy resume command"
              ]
            }
          )
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx8("nav", { className: "cs-tabs", children: /* @__PURE__ */ jsx8(Chips, { label: "Detail sections", options: tabs, value: tab, onChange: setTab }) }),
    /* @__PURE__ */ jsx8("div", { className: "cs-tab", hidden: tab !== "feed", children: /* @__PURE__ */ jsx8(Feed, { sessionId: session.id, live: live && !finished }) }),
    tab !== "feed" && /* @__PURE__ */ jsx8("div", { className: "cs-scroll", children: tab === "tasks" ? /* @__PURE__ */ jsx8(Tasks, { detail }) : /* @__PURE__ */ jsx8(Crew, { detail }) }),
    finished ? /* @__PURE__ */ jsx8("p", { className: "cs-hint cs-readonly", children: "Finished, so this is read-only." }) : /* @__PURE__ */ jsx8(Composer, { session, name: persona.name })
  ] });
}

// src/ui/broadcast.tsx
import { jsx as jsx9, jsxs as jsxs9 } from "react/jsx-runtime";
function Broadcast(props) {
  const [text, setText] = useState4("");
  const [asking, setAsking] = useState4(null);
  const [outcomes, setOutcomes] = useState4([]);
  const custom = useValue3($custom);
  const names = useValue3($names);
  const name = (s) => `${personaOf(s.id, custom[s.id], names[s.id]).name} (${s.name})`;
  const count = (n) => `${n} session${n === 1 ? "" : "s"}`;
  const ask = () => {
    if (text.trim() && props.chosen.length) setAsking(props.chosen);
  };
  const send = async () => {
    const recipients = asking ?? [];
    const message = text.trim();
    const results = await Promise.all(
      recipients.map(async (session) => {
        try {
          await backend.message(session.id, message);
          return { session, problem: null };
        } catch (error) {
          return { session, problem: errorText(error) };
        }
      })
    );
    setOutcomes(results);
    const delivered = results.filter((r) => !r.problem).map((r) => r.session.id);
    if (delivered.length === results.length) setText("");
    props.onSent(delivered);
  };
  return /* @__PURE__ */ jsxs9("div", { className: "cs-composer cs-broadcast", children: [
    outcomes.length > 0 && /* @__PURE__ */ jsx9("ul", { className: "cs-outcomes", "aria-label": "Delivery results", children: outcomes.map(({ session, problem }) => /* @__PURE__ */ jsxs9("li", { className: problem ? "cs-failed" : "cs-ok", children: [
      /* @__PURE__ */ jsx9(Codicon3, { name: problem ? "error" : "pass", size: 13 }),
      /* @__PURE__ */ jsxs9("span", { children: [
        name(session),
        ": ",
        problem ?? "sent"
      ] })
    ] }, session.id)) }),
    /* @__PURE__ */ jsxs9("div", { className: "cs-broadcast-head", children: [
      /* @__PURE__ */ jsx9("span", { children: props.chosen.length ? `Message ${count(props.chosen.length)}` : "Pick who should get the message" }),
      /* @__PURE__ */ jsx9(Button3, { size: "xs", variant: "ghost", onClick: props.onClose, children: "Done" })
    ] }),
    /* @__PURE__ */ jsx9(QuickReplies, { onPick: (reply) => setText(withReply(text, reply)) }),
    /* @__PURE__ */ jsxs9("div", { className: "cs-composer-row", children: [
      /* @__PURE__ */ jsx9(
        Textarea2,
        {
          className: "cs-textarea",
          "aria-label": "Message to the selected sessions",
          maxLength: 8e3,
          rows: 2,
          value: text,
          placeholder: "One message, sent to each of them",
          onChange: (e) => setText(e.target.value),
          onKeyDown: (e) => onSubmitEnter(e, ask)
        }
      ),
      /* @__PURE__ */ jsx9(Button3, { size: "sm", disabled: !text.trim() || !props.chosen.length, onClick: ask, children: "Review" })
    ] }),
    /* @__PURE__ */ jsx9(
      ConfirmDialog2,
      {
        open: asking !== null,
        onClose: () => setAsking(null),
        onConfirm: send,
        dismissOnConfirm: true,
        title: `Send to ${count(asking?.length ?? 0)}?`,
        description: "Each one reads it after its current step.",
        confirmLabel: `Send to ${asking?.length ?? 0}`,
        children: /* @__PURE__ */ jsxs9("div", { className: "cs-review", children: [
          /* @__PURE__ */ jsx9("ul", { children: asking?.map((s) => /* @__PURE__ */ jsxs9("li", { children: [
            /* @__PURE__ */ jsx9(MiniFace, { session: s }),
            /* @__PURE__ */ jsx9("span", { children: name(s) })
          ] }, s.id)) }),
          /* @__PURE__ */ jsx9("blockquote", { children: text.trim() })
        ] })
      }
    )
  ] });
}

// src/ui/cast.tsx
import { Codicon as Codicon4, EmptyState, useValue as useValue4 } from "@hermes/plugin-sdk";
import { useState as useState5 } from "react";

// src/cast.ts
var GROUPS = ["all", "needs", "busy", "quiet", "finished"];
var GROUP_LABELS = {
  all: "All",
  needs: "Needs you",
  busy: "Busy",
  quiet: "Quiet",
  finished: "Finished"
};
function inGroup(group, { state }) {
  if (group === "all") return true;
  if (group === "needs") return needsYou(state);
  if (group === "busy") return isBusy(state) || state === "queued";
  if (group === "quiet") return state === "idle" || state === "asleep" || state === "paused";
  return state === "finished";
}
function found(search, s, persona) {
  const text = [persona.name, s.name, s.cwd, branchName(s.branch), STATE_LABELS[s.state]].join(" ").toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
function arrange(sessions, custom) {
  const rank = (s) => s.state === "waiting" || s.state === "error" ? 0 : custom[s.id]?.pinned ? 1 : 2;
  return [...sessions].sort((a, b) => rank(a) - rank(b));
}

// src/ui/cast.tsx
import { jsx as jsx10, jsxs as jsxs10 } from "react/jsx-runtime";
function unreachable(s) {
  if (s.state === "finished") return "It has finished";
  if (s.state === "paused") return "It is paused";
  return s.canMessage ? null : "It has no inbox";
}
function useItem({ session, current, selection, onOpen }) {
  const { persona, custom } = useCharacter(session.id);
  const blocked = selection ? unreachable(session) : null;
  const picked = selection?.ids.has(session.id) ?? false;
  return {
    persona,
    pinned: custom.pinned,
    picked,
    button: {
      type: "button",
      "aria-pressed": selection ? picked : current,
      "aria-label": `${persona.name}, session ${session.name}`,
      title: blocked ? `${blocked}, so it can't receive a message` : [session.name, session.cwd].filter(Boolean).join("\n"),
      disabled: Boolean(blocked),
      onClick: () => selection ? selection.toggle(session.id) : onOpen(session.id)
    }
  };
}
var Tick = ({ on }) => /* @__PURE__ */ jsx10("span", { className: `cs-tick${on ? " cs-tick-on" : ""}`, children: on && /* @__PURE__ */ jsx10(Codicon4, { name: "check", size: 11 }) });
function Card(props) {
  const { session } = props;
  const now = useNow();
  const { persona, pinned, picked, button } = useItem(props);
  const folder = folderName(session);
  return /* @__PURE__ */ jsxs10("button", { ...button, className: `cs-card cs-is-${session.state}`, children: [
    /* @__PURE__ */ jsxs10("span", { className: "cs-card-top", children: [
      /* @__PURE__ */ jsx10(Face, { seed: persona.faceSeed, look: persona.look, state: session.state, size: 62 }),
      /* @__PURE__ */ jsxs10("span", { className: "cs-names", children: [
        /* @__PURE__ */ jsxs10("span", { className: "cs-persona", children: [
          /* @__PURE__ */ jsx10("span", { className: "cs-cut", children: persona.name }),
          pinned && /* @__PURE__ */ jsx10(Codicon4, { name: "pinned", size: 11 })
        ] }),
        /* @__PURE__ */ jsx10("span", { className: "cs-real", children: session.name }),
        (folder || !session.cwd) && /* @__PURE__ */ jsx10("span", { className: "cs-folder", children: folder ?? "Unknown folder" })
      ] }),
      props.selection && /* @__PURE__ */ jsx10(Tick, { on: picked })
    ] }),
    /* @__PURE__ */ jsx10(StateTag, { session, short: true }),
    /* @__PURE__ */ jsx10("span", { className: "cs-activity", children: activityText(session, now) }),
    /* @__PURE__ */ jsx10(Quip, { session, persona })
  ] });
}
function Row(props) {
  const { session } = props;
  const now = useNow();
  const { persona, pinned, picked, button } = useItem(props);
  const folder = folderName(session);
  return /* @__PURE__ */ jsxs10("button", { ...button, className: `cs-row cs-is-${session.state}`, children: [
    props.selection && /* @__PURE__ */ jsx10(Tick, { on: picked }),
    /* @__PURE__ */ jsx10(Face, { seed: persona.faceSeed, look: persona.look, state: session.state, size: 28 }),
    /* @__PURE__ */ jsxs10("span", { className: "cs-row-text", children: [
      /* @__PURE__ */ jsxs10("span", { className: "cs-row-names", children: [
        /* @__PURE__ */ jsx10("span", { className: "cs-persona-inline", children: persona.name }),
        pinned && /* @__PURE__ */ jsx10(Codicon4, { name: "pinned", size: 11 }),
        /* @__PURE__ */ jsx10("span", { className: "cs-real-inline", children: session.name })
      ] }),
      /* @__PURE__ */ jsxs10("span", { className: "cs-row-activity", children: [
        folder ? `${folder} · ` : "",
        activityText(session, now)
      ] })
    ] }),
    session.state !== "finished" && /* @__PURE__ */ jsx10(StateTag, { session, short: true })
  ] });
}
function Cast(props) {
  const [chosen, setGroup] = useState5("all");
  const [search, setSearch] = useState5("");
  const custom = useValue4($custom);
  const names = useValue4($names);
  const settings = useValue4($settings);
  const withFinished = settings.finished && !props.selection;
  const finished = withFinished ? props.finished : [];
  const group = chosen === "finished" && !withFinished ? "all" : chosen;
  const everyone = [...props.sessions, ...finished];
  const count = (g) => everyone.filter((s) => inGroup(g, s)).length;
  const waiting = props.sessions.filter((s) => needsYou(s.state)).length;
  const options = GROUPS.filter((g) => g !== "finished" || withFinished).map((g) => ({
    id: g,
    label: GROUP_LABELS[g],
    count: count(g),
    alert: g === "needs" && waiting > 0
  }));
  const query = search.trim();
  const show = (s) => inGroup(group, s) && (!query || found(query, s, personaOf(s.id, custom[s.id], names[s.id])));
  const live = arrange(props.sessions.filter(show), custom);
  const done = finished.filter(show);
  const Item = settings.layout === "grid" ? Card : Row;
  const item = (s) => ({
    session: s,
    current: s.id === props.current,
    selection: props.selection,
    onOpen: props.onOpen
  });
  return /* @__PURE__ */ jsxs10("div", { className: "cs-cast", children: [
    /* @__PURE__ */ jsxs10("div", { className: "cs-filters", children: [
      /* @__PURE__ */ jsxs10("label", { className: "cs-search", children: [
        /* @__PURE__ */ jsx10(Codicon4, { name: "search", size: 13 }),
        /* @__PURE__ */ jsx10(
          "input",
          {
            type: "text",
            value: search,
            placeholder: "Name, folder, branch or state",
            "aria-label": "Search sessions",
            onChange: (e) => setSearch(e.target.value),
            onKeyDown: (e) => e.key === "Escape" && setSearch("")
          }
        )
      ] }),
      /* @__PURE__ */ jsx10(Chips, { label: "Filter by state", options, value: group, onChange: setGroup })
    ] }),
    /* @__PURE__ */ jsxs10("div", { className: "cs-scroll", children: [
      live.length > 0 && /* @__PURE__ */ jsx10("div", { className: settings.layout === "grid" ? "cs-grid" : "cs-list", children: live.map((s) => /* @__PURE__ */ jsx10(Item, { ...item(s) }, s.id)) }),
      !live.length && !done.length && /* @__PURE__ */ jsx10(
        EmptyState,
        {
          title: everyone.length ? "Nobody matches" : "No Claude Code sessions running",
          description: everyone.length ? "Try another word or filter." : "They appear here as soon as one starts."
        }
      ),
      done.length > 0 && /* @__PURE__ */ jsxs10("section", { className: "cs-finished", children: [
        /* @__PURE__ */ jsxs10("h3", { children: [
          "Recently finished ",
          /* @__PURE__ */ jsxs10("span", { children: [
            finishedRange(finished.length, props.hours, props.cut),
            ", read-only"
          ] })
        ] }),
        /* @__PURE__ */ jsx10("div", { className: "cs-list", children: done.map((s) => /* @__PURE__ */ jsx10(Row, { ...item(s) }, s.id)) })
      ] })
    ] })
  ] });
}

// src/ui/pane.css
var pane_default = `.cs-root {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--ui-text-primary);
  --cs-warn: var(--ui-status-warning, var(--ui-yellow));
  --cs-gapx: 10px;
}
.cs-root button,
.cs-root input,
.cs-root select {
  font: inherit;
  color: inherit;
}
:where(.cs-root) p,
:where(.cs-root) h2,
:where(.cs-root) h3,
:where(.cs-root) ul,
:where(.cs-root) dl,
:where(.cs-root) dd,
:where(.cs-root) fieldset {
  margin: 0;
  padding: 0;
  border: 0;
  list-style: none;
  min-width: 0;
}
.cs-body {
  display: flex;
  flex: 1;
  min-height: 0;
}
.cs-body > * {
  flex: 1;
  min-width: 0;
  overflow-wrap: break-word;
}
.cs-side,
.cs-cast,
.cs-detail,
.cs-tab {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.cs-cast,
.cs-tab {
  flex: 1;
}
.cs-tab[hidden] {
  display: none;
}
.cs-split .cs-side {
  flex: 0 0 clamp(300px, 40%, 460px);
  border-right: 1px solid var(--ui-stroke-secondary);
}
.cs-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px var(--cs-gapx) 12px;
}
.cs-gap {
  flex: 1;
}
.cs-hint {
  color: var(--ui-text-tertiary);
  font-size: 11px;
}
.cs-pad {
  padding: 12px 0;
}
.cs-problem {
  color: var(--ui-red);
  overflow-wrap: anywhere;
}
.cs-notice {
  padding: 5px var(--cs-gapx);
  color: var(--cs-warn);
  border-bottom: 1px solid var(--ui-stroke-secondary);
  overflow-wrap: anywhere;
}

/* The window buttons lie over the top right corner: whichever row comes first leaves it empty and is
   as tall, so everything after it is below them. The rest of the pane scrolls under that row. */
.cs-clear > :first-child:not(.cs-body),
.cs-clear > .cs-body:first-child .cs-hero-bar {
  box-sizing: border-box;
  min-height: var(--cs-clear-height);
  padding-right: var(--cs-clear-right);
}

/* Top bar, search and filters */
.cs-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px var(--cs-gapx) 2px;
}
.cs-bar strong {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 5px;
  background: none;
  cursor: pointer;
}
.cs-root .cs-icon {
  color: var(--ui-text-secondary);
}
.cs-icon:hover {
  background: var(--chrome-action-hover);
}
.cs-root .cs-icon[aria-pressed="true"] {
  color: var(--ui-accent);
  background: var(--ui-bg-quaternary);
}
.cs-root button:focus-visible,
.cs-root select:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 1px;
}
.cs-filters {
  display: grid;
  gap: 7px;
  padding: 4px var(--cs-gapx) 9px;
}
.cs-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid var(--ui-stroke-secondary);
  border-radius: 6px;
  color: var(--ui-text-tertiary);
}
.cs-search:focus-within {
  border-color: var(--ui-accent);
}
.cs-search input {
  flex: 1;
  min-width: 0;
  height: 27px;
  border: 0;
  outline: 0;
  background: none;
  color: var(--ui-text-primary);
}
.cs-search input::placeholder {
  color: var(--ui-text-tertiary);
}
.cs-chips,
.cs-quick {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.cs-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: 99px;
  background: var(--ui-bg-quaternary);
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}
.cs-root .cs-chip {
  font-size: 11px;
  color: var(--ui-text-secondary);
}
.cs-quick .cs-chip {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cs-chip:hover {
  border-color: var(--ui-stroke-secondary);
}
.cs-chip:disabled {
  opacity: 0.45;
  cursor: default;
}
.cs-root .cs-chip[aria-pressed="true"] {
  border-color: var(--ui-accent);
  color: var(--ui-text-primary);
}
.cs-root .cs-chip-alert {
  color: var(--cs-warn);
  background: color-mix(in srgb, var(--cs-warn) 16%, transparent);
  font-weight: 600;
}
.cs-count {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

/* Cards */
.cs-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(164px, 1fr));
  gap: 8px;
}
.cs-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
  min-width: 0;
  padding: 9px;
  border: 1px solid var(--ui-stroke-tertiary);
  border-radius: 10px;
  background: var(--ui-bg-card);
  text-align: left;
  cursor: pointer;
}
.cs-card:hover {
  border-color: var(--ui-stroke-primary);
}
.cs-card[aria-pressed="true"],
.cs-row[aria-pressed="true"] {
  border-color: var(--ui-accent);
  box-shadow: 0 0 0 1px var(--ui-accent);
}
.cs-card:disabled,
.cs-row:disabled {
  opacity: 0.45;
  cursor: default;
}
.cs-card.cs-is-waiting {
  border-color: var(--cs-warn);
  background: color-mix(in srgb, var(--cs-warn) 9%, transparent);
}
.cs-card.cs-is-error {
  border-color: var(--ui-red);
  background: color-mix(in srgb, var(--ui-red) 9%, transparent);
}
.cs-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.cs-names {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.cs-persona {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}
.cs-cut,
.cs-folder,
.cs-path,
.cs-row-activity {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* The real name is what identifies a session, so it wraps instead of being cut. */
.cs-real {
  color: var(--ui-text-secondary);
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.cs-folder,
.cs-path {
  color: var(--ui-text-tertiary);
  font-size: 11px;
}
.cs-activity {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ui-text-secondary);
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
/* Quips are set apart from everything Claude wrote: italic, faint, behind a dashed rule. */
.cs-quip {
  margin-top: auto;
  padding-top: 5px;
  border-top: 1px dashed var(--ui-stroke-secondary);
  color: var(--ui-text-tertiary);
  font-size: 11px;
  font-style: italic;
  overflow-wrap: anywhere;
}
.cs-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-text-tertiary);
  white-space: nowrap;
}
.cs-state::before {
  content: "";
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}
.cs-state-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.cs-state-working,
.cs-state-reading,
.cs-state-editing,
.cs-state-running,
.cs-state-building {
  color: var(--ui-green);
}
.cs-state-waiting {
  color: var(--cs-warn);
}
.cs-state-error {
  color: var(--ui-red);
}
.cs-state-paused {
  color: var(--ui-cyan);
}
.cs-age {
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-tertiary);
}
.cs-tick {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--ui-text-quaternary);
  border-radius: 4px;
}
.cs-card .cs-tick {
  position: absolute;
  top: 7px;
  left: 7px;
  background: var(--ui-bg-editor);
}
.cs-tick.cs-tick-on {
  border-color: var(--ui-accent);
  background: var(--ui-accent);
  color: var(--ui-bg-editor);
}

/* Rows */
.cs-list {
  display: grid;
  gap: 1px;
}
.cs-row {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 5px 6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: none;
  text-align: left;
  cursor: pointer;
}
.cs-row:hover {
  background: var(--chrome-action-hover);
}
.cs-row.cs-is-waiting {
  background: color-mix(in srgb, var(--cs-warn) 10%, transparent);
}
.cs-row.cs-is-error {
  background: color-mix(in srgb, var(--ui-red) 10%, transparent);
}
.cs-row-names {
  overflow-wrap: anywhere;
}
.cs-row-text {
  display: grid;
  flex: 1;
  min-width: 0;
}
.cs-persona-inline {
  margin-right: 5px;
  font-weight: 600;
}
.cs-real-inline {
  margin-left: 2px;
  color: var(--ui-text-secondary);
}
.cs-row-activity {
  color: var(--ui-text-tertiary);
  font-size: 11px;
}
/* The question is what matters here, so it gets a second line. */
.cs-row.cs-is-waiting .cs-row-activity {
  display: -webkit-box;
  white-space: normal;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.cs-finished {
  margin-top: 16px;
}
.cs-finished h3 {
  padding: 0 6px 5px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-text-secondary);
}
.cs-finished h3 span {
  font-weight: 400;
  color: var(--ui-text-tertiary);
}
.cs-finished .cs-row {
  color: var(--ui-text-secondary);
}

/* Detail */
.cs-hero {
  display: flex;
  flex: none;
  flex-direction: column;
  max-height: 62%;
  border-bottom: 1px solid var(--ui-stroke-secondary);
}
.cs-hero-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 6px var(--cs-gapx) 0;
}
.cs-hero-body {
  display: grid;
  gap: 7px;
  min-height: 0;
  padding: 7px var(--cs-gapx) 9px;
  overflow-y: auto;
}
.cs-hero-main {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.cs-hero-text {
  display: grid;
  min-width: 0;
}
.cs-root h2 {
  overflow: hidden;
  font-size: 16px;
  font-weight: 650;
  line-height: 1.25;
  text-overflow: ellipsis;
}
.cs-role {
  margin-bottom: 5px;
  color: var(--ui-text-tertiary);
  font-size: 11px;
  font-style: italic;
}
.cs-detail .cs-hero .cs-real {
  color: var(--ui-text-primary);
  font-weight: 500;
}
.cs-path {
  direction: rtl;
  text-align: left;
  unicode-bidi: plaintext;
}
.cs-hero-body > .cs-quip {
  margin: 0;
  padding: 5px 9px;
  border: 1px dashed var(--ui-stroke-secondary);
  border-radius: 8px;
  font-size: 12px;
}
.cs-now {
  overflow-wrap: anywhere;
}
/* What a waiting session asks. Nothing in it looks like a button, because nothing in it is one. */
.cs-asking {
  display: grid;
  gap: 9px;
  padding: 8px 10px;
  border-left: 3px solid var(--cs-warn);
  border-radius: 3px;
  background: color-mix(in srgb, var(--cs-warn) 9%, transparent);
  overflow-wrap: anywhere;
}
.cs-question {
  font-size: 13px;
  font-weight: 600;
  white-space: pre-wrap;
}
.cs-asking ul {
  display: grid;
  gap: 4px;
  margin: 5px 0 2px;
  padding-left: 16px;
  list-style: disc;
}
.cs-asking li span {
  display: block;
  color: var(--ui-text-secondary);
  font-size: 11px;
}
.cs-plan {
  max-height: 260px;
  overflow-y: auto;
  white-space: pre-wrap;
}
.cs-facts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 6px 10px;
}
.cs-facts dt {
  color: var(--ui-text-tertiary);
  font-size: 10.5px;
}
.cs-facts dd {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.cs-editor {
  display: grid;
  gap: 7px;
  padding: 9px;
  border-radius: 8px;
  background: var(--ui-bg-card);
}
.cs-editor label {
  display: grid;
  grid-template-columns: 84px 1fr;
  align-items: center;
  gap: 8px;
}
.cs-editor select {
  height: 28px;
  padding: 0 6px;
  border: 1px solid var(--ui-stroke-secondary);
  border-radius: 4px;
  background: var(--ui-bg-editor);
}
.cs-tabs {
  flex: none;
  padding: 8px var(--cs-gapx) 6px;
}

/* Feed */
.cs-feed-bar {
  padding: 0 var(--cs-gapx) 6px;
}
.cs-feed-bar .cs-chip {
  background: none;
}
.cs-feed {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-anchor: none;
  padding: 0 var(--cs-gapx) 10px;
}
.cs-day {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 0 4px;
  color: var(--ui-text-tertiary);
  font-size: 10.5px;
}
.cs-day::before,
.cs-day::after {
  content: "";
  flex: 1;
  border-top: 1px solid var(--ui-stroke-tertiary);
}
.cs-entry {
  display: flex;
  gap: 8px;
  padding: 4px 0;
}
.cs-time {
  flex: none;
  color: var(--ui-text-quaternary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 17px;
}
.cs-entry-body {
  flex: 1;
  min-width: 0;
}
.cs-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.cs-clamp {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 8;
}
/* Markdown. Blocks can't be clamped by counting lines, so a long entry is cut by height and fades out. */
.cs-md.cs-clamp {
  display: block;
  max-height: 11.5em;
  mask-image: linear-gradient(#000 calc(100% - 2.2em), transparent);
}
.cs-md > * + *,
.cs-md li > :is(p, pre, .cs-table) {
  margin-top: 7px;
}
.cs-root .cs-md :is(h3, h4) {
  font-size: 13px;
  font-weight: 650;
}
.cs-root .cs-md h4 {
  font-size: 12px;
}
.cs-md > * + :is(h3, h4) {
  margin-top: 11px;
}
.cs-root .cs-md :is(ul, ol) {
  padding-left: 18px;
  list-style: disc;
}
.cs-root .cs-md ol {
  padding-left: 22px;
  list-style: decimal;
}
.cs-md li {
  padding-left: 2px;
}
.cs-md li + li,
.cs-md li > :is(ul, ol) {
  margin-top: 2px;
}
.cs-md li::marker {
  color: var(--ui-text-tertiary);
}
.cs-md :is(strong, th) {
  font-weight: 650;
}
.cs-md em {
  font-style: italic;
}
.cs-root .cs-md :is(code, pre) {
  font-family: var(--dt-font-mono, ui-monospace, monospace);
  font-size: 11px;
}
.cs-md code {
  padding: 0 3px;
  border-radius: 3px;
  background: var(--ui-bg-quaternary);
}
.cs-md pre {
  position: relative;
  margin: 0;
  padding: 6px 8px;
  overflow-x: auto;
  border-radius: 5px;
  background: var(--ui-bg-quaternary);
  white-space: pre;
}
.cs-md pre[data-language]::before {
  content: attr(data-language);
  display: block;
  color: var(--ui-text-tertiary);
  font-size: 10px;
}
.cs-md pre code {
  padding: 0;
  background: none;
}
.cs-table {
  overflow-x: auto;
}
.cs-md table {
  border-collapse: collapse;
}
.cs-md :is(th, td) {
  min-width: 48px;
  max-width: 320px;
  padding: 3px 8px;
  border: 1px solid var(--ui-stroke-secondary);
  text-align: left;
  vertical-align: top;
  overflow-wrap: break-word;
}
.cs-md hr {
  height: 0;
  margin: 9px 0;
  border: 0;
  border-top: 1px solid var(--ui-stroke-secondary);
}
.cs-entry-tool {
  color: var(--ui-text-tertiary);
}
/* A closed tool call is one tight line with its toggle at the end. */
.cs-entry-tool {
  padding: 1px 0;
}
.cs-entry-tool .cs-entry-body:has(.cs-clamp) {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.cs-entry-tool .cs-clamp {
  flex: 1;
  min-width: 0;
  -webkit-line-clamp: 2;
}
.cs-tool {
  color: var(--ui-text-secondary);
}
.cs-server {
  color: var(--ui-text-quaternary);
  font-size: 10.5px;
}
.cs-input {
  font-family: var(--dt-font-mono, ui-monospace, monospace);
  font-size: 11px;
}
.cs-entry-note .cs-entry-body,
.cs-entry-prompt .cs-entry-body {
  padding-left: 8px;
  border-left: 2px solid var(--ui-accent);
}
.cs-entry-prompt .cs-entry-body {
  border-left-color: var(--ui-stroke-primary);
}
.cs-entry-error {
  color: var(--ui-red);
}
.cs-kind {
  display: block;
  color: var(--ui-text-tertiary);
  font-size: 10.5px;
}
.cs-more {
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.cs-root .cs-more {
  color: var(--ui-text-tertiary);
  font-size: 11px;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.cs-root .cs-more:hover {
  color: var(--ui-text-primary);
}

/* Tasks and subagents */
.cs-todo {
  display: flex;
  gap: 7px;
  padding: 3px 0;
  align-items: baseline;
  overflow-wrap: anywhere;
}
.cs-todo-completed {
  color: var(--ui-text-tertiary);
  text-decoration: line-through;
}
.cs-todo-in_progress {
  font-weight: 600;
}
.cs-agent {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}
.cs-agent-face {
  display: grid;
  flex: 0 0 40px;
  place-items: center;
}
.cs-agent-text {
  display: grid;
  min-width: 0;
}
.cs-agent strong {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.cs-agent-text span {
  overflow: hidden;
  color: var(--ui-text-tertiary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-agent-done strong {
  font-weight: 400;
  color: var(--ui-text-secondary);
}

/* Composer and broadcast */
.cs-composer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  flex: none;
  gap: 7px;
  padding: 8px var(--cs-gapx);
  border-top: 1px solid var(--ui-stroke-secondary);
}
.cs-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.cs-root .cs-textarea {
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: 40px;
  max-height: 140px;
  resize: none;
  font-size: 12px;
}
.cs-readonly {
  padding: 8px var(--cs-gapx);
  border-top: 1px solid var(--ui-stroke-secondary);
}
.cs-broadcast-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
}
.cs-outcomes {
  display: grid;
  gap: 3px;
  max-height: 120px;
  overflow-y: auto;
}
.cs-outcomes li {
  display: flex;
  gap: 6px;
  align-items: baseline;
  overflow-wrap: anywhere;
}
.cs-ok > :first-child {
  color: var(--ui-green);
}
.cs-failed {
  color: var(--ui-red);
}
/* In a dialog, so outside .cs-root. */
.cs-review {
  display: grid;
  gap: 10px;
  font-size: 12px;
}
.cs-review ul {
  display: grid;
  gap: 5px;
  max-height: 40vh;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.cs-review li {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-wrap: anywhere;
}
.cs-review blockquote {
  max-height: 20vh;
  margin: 0;
  padding: 4px 10px;
  overflow-y: auto;
  border-left: 2px solid var(--ui-accent);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* Settings */
.cs-preferences {
  display: flex;
  flex-direction: column;
}
.cs-preferences-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  padding: 14px var(--cs-gapx);
  overflow-y: auto;
}
.cs-setting {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.cs-setting strong {
  font-weight: 600;
}
.cs-setting-tall {
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
}
`;

// src/ui/preferences.tsx
import { Button as Button4, Switch, Textarea as Textarea3, useValue as useValue5 } from "@hermes/plugin-sdk";
import { useState as useState6 } from "react";
import { jsx as jsx11, jsxs as jsxs11 } from "react/jsx-runtime";
var TOGGLES = [
  ["quips", "Quips", "The lines characters mutter. They come from this plugin, not from the session."],
  ["motion", "Animated faces", "Blinking and breathing. Always off when your system asks for reduced motion."],
  ["finished", "Recently finished", "Show sessions that ended a while ago, read-only."]
];
function Preferences({ onClose }) {
  const settings = useValue5($settings);
  const [replies, setReplies] = useState6(settings.quickReplies.join("\n"));
  const change = (text) => {
    setReplies(text);
    const lines = text.split("\n").map((l) => l.trim().slice(0, 500));
    setSettings({ quickReplies: [...new Set(lines.filter(Boolean))].slice(0, 12) });
  };
  return /* @__PURE__ */ jsxs11("div", { className: "cs-preferences", children: [
    /* @__PURE__ */ jsxs11("div", { className: "cs-hero-bar", children: [
      /* @__PURE__ */ jsx11(IconButton, { icon: "arrow-left", label: "Back", onClick: onClose }),
      /* @__PURE__ */ jsx11("h2", { children: "Settings" })
    ] }),
    /* @__PURE__ */ jsxs11("div", { className: "cs-preferences-body", children: [
      TOGGLES.map(([key2, label, help]) => /* @__PURE__ */ jsxs11("div", { className: "cs-setting", children: [
        /* @__PURE__ */ jsxs11("div", { children: [
          /* @__PURE__ */ jsx11("strong", { children: label }),
          /* @__PURE__ */ jsx11("p", { className: "cs-hint", children: help })
        ] }),
        /* @__PURE__ */ jsx11(
          Switch,
          {
            size: "xs",
            "aria-label": label,
            checked: settings[key2],
            onCheckedChange: (on) => setSettings({ [key2]: on })
          }
        )
      ] }, key2)),
      /* @__PURE__ */ jsxs11("div", { className: "cs-setting cs-setting-tall", children: [
        /* @__PURE__ */ jsx11("strong", { children: "Quick replies" }),
        /* @__PURE__ */ jsx11("p", { className: "cs-hint", children: "One per line, up to 12. They fill the message box; you still press Send." }),
        /* @__PURE__ */ jsx11(
          Textarea3,
          {
            className: "cs-textarea",
            "aria-label": "Quick replies",
            rows: 6,
            value: replies,
            onChange: (e) => change(e.target.value)
          }
        ),
        /* @__PURE__ */ jsx11("div", { children: /* @__PURE__ */ jsx11(Button4, { size: "xs", variant: "ghost", onClick: () => change(DEFAULTS.quickReplies.join("\n")), children: "Restore defaults" }) })
      ] })
    ] })
  ] });
}

// src/ui/pane.tsx
import { Fragment as Fragment9, jsx as jsx12, jsxs as jsxs12 } from "react/jsx-runtime";
var WIDE = 680;
function Pane({ copy }) {
  const root = useRef2(null);
  const width = useWidth(root);
  const clear = useClearance(root);
  const onScreen = useOnScreen();
  const now = useClock(onScreen);
  const settings = useValue6($settings);
  const [openId, setOpenId] = useState7(loadSelected);
  const [preferences, setPreferences] = useState7(false);
  const [chosen, setChosen] = useState7(null);
  const running = useQuery3({
    queryKey: SESSIONS_KEY,
    queryFn: backend.sessions,
    refetchInterval: 4e3,
    enabled: onScreen,
    retry: false,
    staleTime: 0
  });
  const old = (running.data?.api ?? 1) < 2;
  const past = useQuery3({
    queryKey: [ID, "finished"],
    queryFn: backend.finished,
    refetchInterval: 3e4,
    enabled: onScreen && settings.finished && Boolean(running.data) && !old,
    retry: false,
    staleTime: 0
  });
  const sessions = running.data?.sessions ?? [];
  const live = new Set(sessions.map((s) => s.id));
  const finished = settings.finished ? (past.data?.sessions ?? []).filter((s) => !live.has(s.id)) : [];
  const custom = useValue6($custom);
  const everyone = [...sessions, ...finished];
  const ids = everyone.map((s) => s.id).join();
  useLayoutEffect3(() => settleNames(everyone), [ids, custom]);
  const lastSeen = useRef2(null);
  const listed = everyone.find((s) => s.id === openId);
  if (listed) lastSeen.current = listed;
  const ghost = !listed && running.data && lastSeen.current?.id === openId ? lastSeen.current : null;
  const open = listed ?? (ghost && { ...ghost, state: "finished", activity: null, build: null }) ?? null;
  const show = (id) => {
    setOpenId(id);
    saveSelected(id);
  };
  const toggle = (id) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  const wide = width >= WIDE;
  const castVisible = !preferences && (wide || !open || chosen !== null);
  const problem = running.error ? errorText(running.error) : null;
  let body = null;
  if (!running.data) {
    body = problem ? /* @__PURE__ */ jsx12(
      EmptyState2,
      {
        title: "Can't reach the sessions backend",
        description: `${problem}. It has to be enabled in the profile you are using, so open a chat of the profile it was installed for.`
      }
    ) : /* @__PURE__ */ jsx12(EmptyState2, { title: "Loading sessions…" });
  } else if (preferences) {
    body = /* @__PURE__ */ jsx12(Preferences, { onClose: () => setPreferences(false) });
  } else {
    body = /* @__PURE__ */ jsxs12(Fragment9, { children: [
      castVisible && /* @__PURE__ */ jsxs12("div", { className: "cs-side", children: [
        /* @__PURE__ */ jsx12(
          Cast,
          {
            sessions,
            finished,
            hours: past.data?.hours ?? 0,
            cut: past.data?.cut,
            current: open?.id ?? null,
            selection: chosen && { ids: chosen, toggle },
            onOpen: show
          }
        ),
        chosen && /* @__PURE__ */ jsx12(
          Broadcast,
          {
            chosen: sessions.filter((s) => chosen.has(s.id) && !unreachable(s)),
            onSent: (sent) => setChosen((now2) => new Set([...now2 ?? []].filter((id) => !sent.includes(id)))),
            onClose: () => setChosen(null)
          }
        )
      ] }),
      open && (wide || !chosen) && /* @__PURE__ */ jsx12(Detail, { session: open, live: onScreen, copy, onBack: () => show(null) }, open.id)
    ] });
  }
  return /* @__PURE__ */ jsxs12(Now, { value: now, children: [
    /* @__PURE__ */ jsx12("style", { children: faces_default + pane_default }),
    /* @__PURE__ */ jsxs12(
      "div",
      {
        ref: root,
        className: `cs-root${wide && open ? " cs-split" : ""}${onScreen && settings.motion ? "" : " cs-still"}${clear.className}`,
        style: clear.style,
        children: [
          castVisible && running.data && /* @__PURE__ */ jsxs12("div", { className: "cs-bar", children: [
            /* @__PURE__ */ jsxs12("strong", { children: [
              sessions.length,
              " running"
            ] }),
            /* @__PURE__ */ jsx12("span", { className: "cs-gap" }),
            /* @__PURE__ */ jsx12(
              IconButton,
              {
                icon: settings.layout === "grid" ? "list-unordered" : "layout",
                label: settings.layout === "grid" ? "Show as a list" : "Show as cards",
                onClick: () => setSettings({ layout: settings.layout === "grid" ? "list" : "grid" })
              }
            ),
            /* @__PURE__ */ jsx12(
              IconButton,
              {
                icon: "megaphone",
                label: "Message several sessions",
                pressed: chosen !== null,
                onClick: () => setChosen(chosen ? null : /* @__PURE__ */ new Set())
              }
            ),
            /* @__PURE__ */ jsx12(IconButton, { icon: "settings-gear", label: "Settings", onClick: () => setPreferences(true) })
          ] }),
          running.data && problem && /* @__PURE__ */ jsxs12("p", { className: "cs-notice", children: [
            "Not updating: ",
            problem
          ] }),
          running.data?.warning && /* @__PURE__ */ jsx12("p", { className: "cs-notice", children: running.data.warning }),
          running.data && old && /* @__PURE__ */ jsx12("p", { className: "cs-notice", children: "The backend is older than this pane. Install both parts to see everything." }),
          Boolean(past.error) && /* @__PURE__ */ jsxs12("p", { className: "cs-notice", children: [
            "Finished sessions are unavailable: ",
            errorText(past.error)
          ] }),
          /* @__PURE__ */ jsx12("div", { className: "cs-body", children: body })
        ]
      }
    )
  ] });
}

// src/index.tsx
import { jsx as jsx13 } from "react/jsx-runtime";
var plugin = {
  id: ID,
  name: "Claude Sessions",
  description: "See, message, pause and resume the Claude Code sessions running on this machine.",
  register(ctx) {
    connect(ctx);
    loadStore(ctx);
    ctx.register({
      id: "pane",
      area: "panes",
      title: "Claude sessions",
      data: { placement: "right", width: "380px" },
      render: () => /* @__PURE__ */ jsx13(Pane, { copy: (text) => ctx.os.writeClipboard(text) })
    });
    ctx.register({
      id: "show",
      area: PALETTE_AREA,
      data: {
        id: `${ID}.show`,
        label: "Show Claude sessions",
        keywords: ["claude", "code", "sessions", "monitor", "pause", "cast"],
        run: () => host3.revealPane?.(PANE)
      }
    });
  }
};
var index_default = plugin;
export {
  index_default as default
};
