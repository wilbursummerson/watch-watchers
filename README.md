# Watch Watchers

A local CRM for watch dealers. It reads WhatsApp group exports and turns them into inventory, buyer and seller pairings, dealer records and market data.

## Run it

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5199. Always use this address: saved notes and stages belong to it.

Put WhatsApp exports (`.zip`, from Export chat > Attach media) in the project folder or in `chats/`, then reload the page. You can also use **Add export** in the app, which lasts until you reload.

Everything stays on your machine. The server listens on 127.0.0.1 only, exports are ignored by git, and stages, notes and tags are saved in the browser's localStorage.

## My stock

Add the watches you own one at a time with photos, or upload a CSV. **Download CSV** gives you a file with the right columns, and doubles as a backup of everything except photos. It starts with made-up demo watches, which **Clear demo stock** removes. Details are kept in localStorage and photos in IndexedDB, both in this browser only.

## Past sales

`data/wjs-jewellers.csv` holds sales from the wjs.jewellers Instagram account that are no longer in the chats. They show on that dealer's record, which search finds by name or by WJS Jewellers. They are not part of My stock or the market figures.

## How to read the numbers

- **Sold** comes from "sold" and "done" messages. Exports do not say which post a message replies to, so each one is matched to the seller's own live listings. Time to sell uses firm matches only.
- **vs median** needs at least 3 asks for the ref, from the last 180 days when possible.
- **Stale** means not reposted for 30 days.
- Ages count back from the newest message, not from today.

## Code

- `src/parse`: zip, messages, prices, refs. Teach it new watches in `catalog.ts`.
- `src/domain`: listings, market stats, dealers, pairings and their scoring.
- `src/state`, `src/ui`: saved data and the interface.

`npm test` runs the tests, and `npm run build` type-checks and builds.
