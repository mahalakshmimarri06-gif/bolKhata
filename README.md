# BolKhata

A voice-first udhaar ledger for kirana shop owners in India. The shopkeeper taps one mic button and says
"Ramesh anna ki 250 udhaar" in Telugu, Hindi, English or a mix. The app repeats it back, asks for a yes,
saves it, and speaks the new total. Balances can be asked by voice too.

## Run it

    docker compose up --build

Then open http://localhost:3000

No API keys are needed. Without Docker: `node server.js` (Node 18 or newer).

## How it works

- `public/parser.js`: reads the spoken sentence (name, amount, udhaar or payment, balance question).
  Understands numbers in digits and words in English, Hindi and Telugu.
- `public/app.js`: the voice flow. Listens, confirms, asks again when unsure, shows a tap-to-enter
  screen after two failed tries.
- `server.js`: serves the app and stores the ledger in `data/ledger.json`.

Speech recognition and spoken replies use the browser's built-in Web Speech API (best in Chrome).
Nothing is saved until the shopkeeper confirms.

## Try these

- "Ramesh anna ki 250 udhaar"
- "Ramesh anna 100 icharu" (payment)
- "Lakshmi akka ki entha baki undi?" (balance)
- "రమేష్ అన్నకి 250 రూపాయలు అప్పు"
- "रमेश को दो सौ पचास रुपये उधार"
