// The host's and the players' guides. Words only: app.js shows them as pages (#host-guide, #player-guide) and in the Help pop-up.
// **Bold** marks the exact words on a button. If you rename a button, change it here too: node tests/room.js checks them.
const Guide = {
  host: { title: 'Host guide', intro: 'Phones take the place of score sheets. You still need cards and boards, and each pair needs one phone.', parts: [
    { h: 'Before anyone arrives', steps: [
      'Open the Movement planner. Choose pairs or teams, how many, and how long you have.',
      'Press **Set up phone scoring**. Name the session and, for pairs, choose how to score it. Matchpoints is the usual choice.',
      'If your boards were dealt from a PBN file, add it. Players can then see each round’s hands. Without it, they see only the scores.',
      'If your club has a member list in Google Sheets, link it. Players can then join with their member numbers.',
      'Want the bidding as well? Tick **Players enter the auction**. It takes a few more taps after each board, and players can skip it.',
      'Press **Open the room**, and write down your host PIN.'] },
    { h: 'When players arrive', steps: [
      'Give each pair a number. In teams, tell each pair which half of which team they are.',
      'Show everyone the QR code or the room code, or press **Copy link** and send it to them.',
      'Playing too? Press **Play on this phone too**, then join as your own pair.',
      'When everyone has joined, press **Start round 1**. Each phone shows its table, direction and boards.'] },
    { h: 'During play', list: [
      'The bars show how far each table has got.',
      'A round ends by itself once every score is in and agreed. The hands then open, and the phones show the next table.',
      'If a table has finished but its bar isn’t full, a score is missing or hasn’t been agreed. Ask them to check their phones.',
      'To fix a score, open **All scores** and press the board. You can do this at any time, even after the round.',
      'To start or stop asking for the auction, tick or untick **Players enter the auction** under Room.',
      'If you’re playing too, **All scores** could give away boards you haven’t played.',
      'Out of time? Press **End this round now**. Boards without a score are left out of the results.'] },
    { h: 'At the end', list: [
      'After the last round, every phone shows the final results and all the hands.',
      'To keep them, press **Upload to results site**. This needs the club’s admin password. If you don’t have it, give the club your room code.',
      'Rooms are deleted after 3 days, so upload before then.'] },
    { h: 'If something goes wrong', ask: [
      ['A pair has no phone', 'Their opponents enter the score, then show them the phone to agree. If nobody at the table has a phone, enter the scores yourself under **All scores**.'],
      ['Someone joined as the wrong pair', 'Press **Free** beside that pair. Then both pairs can join again.'],
      ['A player’s phone died', 'Their partner joins as the same pair, using the PIN beside that pair on your page.'],
      ['Your own phone or computer died', 'On another device, go to tools.xmmbridge.club/room, enter the room code, press **I’m the host** and type your host PIN.'],
      ['The internet dropped', 'Carry on playing. Scores are saved on each phone and sent when it’s back.'],
      ['A name is wrong', 'Press **Edit names** beside that pair.']] }] },
  player: { title: 'How to use your phone', intro: 'Your phone tells you where to sit, and takes the place of the score sheet. One phone is enough for you and your partner.', parts: [
    { h: 'Join', steps: [
      'Scan the host’s QR code, or go to tools.xmmbridge.club/room and type the room code.',
      'Choose your pair. Your host will tell you which one you are.',
      'Enter both names, or your member numbers if it asks for them. Press **Join**.'] },
    { h: 'Each round', steps: [
      'Go to the table on your phone. Check your direction, N-S or E-W, and your boards.',
      'After each board, N-S presses it and enters the score: the contract, who played it, and how many tricks that side made. 4♠ just made is 10 tricks.',
      'If it asks for the auction, tap in every call, starting with the dealer. It works out the contract for you. Can’t remember it? Press **Skip the auction**.',
      'E-W checks the score on their own phone, then presses **Agree** or **Wrong**. If it’s wrong, N-S fixes it.',
      'When you’ve finished, wait for the other tables. Your phone changes by itself when the next round starts.'] },
    { h: 'After each round', list: [
      'You can see the hands you’ve just played, if the host added them, and your scores. If you entered the auction, it’s there too.',
      'Other tables may not have played those boards yet, so keep your voice down when you talk about them.',
      'The full results appear at the end.'] },
    { h: 'If something goes wrong', ask: [
      ['Everyone passed, or you ran out of time', 'In the score box, choose **Passed out** or **Not played**. If it asks for the auction, press **Skip the auction** first.'],
      ['Your opponents have no phone', 'Enter the score, show it to them, then press **Agree** for them.'],
      ['You spotted a mistake after the round ended', 'Ask the host to change it.'],
      ['You closed the page', 'Go back to tools.xmmbridge.club/room on the same phone. Your session is under **Your rooms**.'],
      ['Your phone died', 'Your partner joins as the same pair. The host has the PIN.'],
      ['No connection', 'Keep playing and entering scores. They’re saved on your phone and sent when it’s back.']] }] },
};
if (typeof module !== 'undefined') module.exports = Guide;
