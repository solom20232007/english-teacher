# My English Teacher

A personal web page for practising spoken English with an animated teacher.

- Open conversations, a level test and eight real situations
- Written corrections after every sentence
- 24 grammar lessons from A1 to B2: explanation, speaking practice, quiz
- Repeat-after-me practice, word review and progress

## Use it

Open the page in Chrome or Edge, connect a free Gemini key from https://aistudio.google.com/apikey, and allow the microphone.

## Privacy

There is no server. The key and your progress are saved in your browser only. What you say is sent to Google Gemini.
**Never put your key in this repository.** Other pages on the same `github.io` address can read the same browser storage, so publish only pages you trust there.

## Run it on your computer

`python -m http.server 8000`, then open http://localhost:8000

## Credits

Lip-sync rules: [TalkingHead](https://github.com/met4citizen/TalkingHead) by Mika Suominen (MIT, see `js/lipsync-LICENSE.txt`). Font: Readex Pro (SIL OFL, see `fonts/LICENSE.txt`). Teacher pictures were made with Gemini.
