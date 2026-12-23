# Red Tetris

Multiplayer Tetris in the browser. The client is a React and Redux single page app. The server is Node with socket.io. Everything is TypeScript.

## Run

```
npm install
npm run build
npm start
```

The game is then on `http://localhost:3000`. The port comes from `PORT` in a `.env` file (git-ignored, see `.env.example`).

For development, run `npm run dev:server` and `npm run dev` in two terminals. Vite serves the client on port 5173 and sends `/socket.io` to the server on port 3000.

`npm test` runs the tests. `npm run coverage` runs them with coverage and fails under 70% of statements, functions and lines, or 50% of branches.

## Play

Open `http://localhost:3000/<room>/<player_name>`, or fill the form on the home page. A room and a name are 1 to 20 characters: letters, digits, space, `_`, `.` or `-`, starting with a letter or a digit. A room name is not case sensitive, and a name must be free in the room.

The first player in a room is the host. Only the host starts and restarts a round. Nobody can join while a round runs. A room holds 8 players at most. The last player standing wins. Playing alone is allowed, and the round ends when you top out.

| Key | Action |
| --- | --- |
| Left, Right | Move the piece |
| Up | Turn the piece |
| Down | Drop one row |
| Space | Drop to the bottom and lock at once |

## Rules

The field is 10 columns by 20 rows. Everyone in a room gets the same pieces in the same order, from shuffled bags of the 7 pieces. Pieces turn with the Super Rotation System and its wall kicks.

The fall speed is constant, one row every 800 ms. A piece that touches the pile locks on the next tick, so there is time to slide or turn it. A hard drop locks at once.

When you clear n lines, every opponent still playing gets n minus 1 penalty rows. A penalty row is full and cannot be cleared. It is added under the pile right after the next lock. Each opponent's column heights are shown under their name.

You lose when a new piece has no room to appear, when a piece locks above the field, or when penalty rows push blocks out of the top.

## Zone mode

The host chooses Classic or Zone in the lobby. Zone is an extra mode on the same field. Classic has none of what follows: no score, no hold, no Zone, and the speed never changes.

A clear of n lines scores 100 times n squared. Every 10 lines is a new stage, up to stage 3. The fall speed goes from 800 ms to 600 ms to 450 ms, and the scene and colours change with each stage.

C holds the piece, once for each piece.

Each cleared line fills one eighth of the Zone meter. When the ring says MAX, Z starts the Zone. It lasts 10 seconds. The piece stops falling, Down drops it one row and locks it when it cannot move, and full rows are not cleared. They are kept at the bottom as white rows. The Zone ends when the time is up, or when the next piece has no room. Then all the white rows clear together, as one clear of n lines. The other players get n minus 1 penalty rows, as for any other clear.

## Sound

The music starts with a round and stops when it ends. Three tracks play one after the other and start again from the first. The button at the top right mutes the sound, and the choice is kept in the browser. If the browser blocks sound until you interact, the music starts on the first key press or click.

The music gets brighter as the stack climbs: a low pass filter opens from 2 kHz when the field is empty to 20 kHz when it is full. The sound effects are generated in the browser with Web Audio, so there are no sound files for them. Lock, clear and the Zone release wait for the next sixteenth note of the track that plays. In Zone mode, the Zone muffles the music, and stage 2 and stage 3 add a generated kick and hats on top of the track.

## How it is built

The game logic is in `client/src/engine.ts`. It is a pure function, `step(state, action)`, that returns a new state and a list of events. It reads no clock. The gravity timer sends a `tick` action. A Redux thunk in `client/src/actions.ts` calls `step`, stores the state, and sends the events to the socket.

Each client holds its own board, so keys react at once. The server holds the rest: rooms, the host, the piece sequence, penalties and spectrums. The server classes are `Piece` and `PieceSequence` (`server/piece.ts`), `Player` (`server/player.ts`) and `Game` (`server/game.ts`). `server/rooms.ts` connects them to socket.io. `server/static.ts` serves the built client.

## Network protocol

Messages from the client:

| Message | Payload | Meaning |
| --- | --- | --- |
| `join` | `{ room, name }` | Enter a room, once per connection |
| `start` | `{ mode }` | Host only. Start or restart a round. `mode` is `classic` or `zone` |
| `locked` | `{ board, cleared }` | A piece locked. The board is after the lock |
| `pieces:more` | `{ from }` | The queue is low. `from` is the number of pieces held |
| `zone:end` | `{ board, cleared }` | Zone rounds only. The Zone ended and `cleared` white rows (up to 20) cleared at once |
| `lost` | none | This player topped out |

Messages from the server:

| Message | Payload | Meaning |
| --- | --- | --- |
| `room` | `{ players, host, out, status }` | The room changed. `status` is `lobby`, `playing` or `over` |
| `join:error` | `{ reason }` | The join was refused |
| `game:start` | `{ mode, pieces }` | A round starts with the first 14 pieces |
| `pieces` | `{ from, list }` | More pieces, to continue after index `from` |
| `spectrum` | `{ player, heights }` | Column heights of another player, sent to the others |
| `penalty` | `{ rows }` | Penalty rows to add |
| `game:over` | `{ winner }` | The round ended. `winner` is a name, or null |

Leaving a room is closing the page. The server sees the disconnect, marks the player out, and gives the host to the next player if needed.

The server does not trust the client. It checks:

- Every payload: names, a 20 by 10 board of known cells, a cleared count from 0 to 4 (0 to 20 for `zone:end`), an integer `from`.
- Cleared lines against locks: `10 * cleared <= 4 * locks` for the whole round, since a piece has 4 cells and a line has 10.
- At most 25 `locked` messages per second per player.
- Pieces are served at most 28 ahead of the locks of that player, and only when `from` matches what was already served.
- Only the host starts, nobody joins during a round, and a room holds 8 players.
- `zone:end` is ignored unless the round was started in Zone mode.
- Empty rooms are deleted.

## Credits

See `CREDITS.md`.
