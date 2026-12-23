/**
 * Twelve temperaments and what they mutter in each state.
 *
 * Every line has to stay true whatever the session is doing beyond the state itself, so
 * lines are opinions and attitudes, never claims about results. A fact only appears through
 * a placeholder, and a line is skipped while its fact is unknown:
 *   {tool} the tool running now   {for} time in this state   {left} open to-dos (two or more)   {agents} busy subagents (two or more)
 */
import type { State } from '../states.ts'

export interface Archetype {
  id: string
  name: string
  temperament: string
  lines: Record<State, readonly string[]>
}

type Script = Record<State, string>

function archetype(id: string, name: string, temperament: string, script: Script): Archetype {
  const lines = Object.fromEntries(
    Object.entries(script).map(([state, text]) => [state, text.trim().split(/\s*\n\s*/)]),
  ) as Record<State, string[]>
  return { id, name, temperament, lines }
}

export const ARCHETYPES: readonly Archetype[] = [
  archetype('stoic', 'The Stoic', 'Unmoved by success, failure or deadlines.', {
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
      I came, I processed, I exited.`,
  }),
  archetype('detective', 'The Detective', 'Suspects everyone, especially the config file.', {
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
      Closed. Whether it's solved is above my pay grade.`,
  }),
  archetype('salt', 'The Old Salt', 'Has sailed worse repositories in worse weather.', {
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
      She's in port. Go and count the cargo yourself.`,
  }),
  archetype('butler', 'The Butler', 'Impeccable service, faintly disappointed.', {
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
      The lamps are out. The door is locked.`,
  }),
  archetype('conspiracist', 'The Conspiracist', 'Knows what the linter is really for.', {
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
      Read it quickly. Then read it again backwards.`,
  }),
  archetype('thespian', 'The Thespian', 'Treats every task as opening night.', {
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
      The reviews will be in the transcript.`,
  }),
  archetype('bureaucrat', 'The Bureaucrat', 'Will do it, once the form is complete.', {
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
      Everything I did is minuted.`,
  }),
  archetype('commentator', 'The Commentator', 'Calls the play whether or not there is one.', {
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
      It's over! I have so many adjectives left!`,
  }),
  archetype('naturalist', 'The Naturalist', 'Observes the codebase from behind a bush.', {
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
      Gone. We were lucky to see it.`,
  }),
  archetype('librarian', 'The Night Librarian', 'Whispers. Remembers what you borrowed.', {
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
      The end. There's a blank page after it. I always check.`,
  }),
  archetype('pessimist', 'The Site Engineer', 'Has seen production. Expects rain.', {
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
      Gone home. If it leaks, it's in the notes.`,
  }),
  archetype('chef', 'The Chef', 'Runs the terminal like a Friday service.', {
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
      Last ticket's off the rail. Goodnight.`,
  }),
]
