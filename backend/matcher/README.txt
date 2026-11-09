FINGERPRINT MATCHER  (SourceAFIS compiled to WebAssembly)
=========================================================
Runs INSIDE your Node backend. No extra npm packages, no JDK, no .NET, no second server.

Files
  matcher.wasm              the compiled matcher (~4.7 MB)
  wasm_exec.cjs             Go's official Node bridge (from Go 1.22.2; must match matcher.wasm)
  fingerprintMatcher.js     loads the wasm and exposes matchImages(a, b)
  source/main.go            the Go wrapper that was compiled into matcher.wasm
  LICENSE-go-sourceafis.txt Apache 2.0 licence of the Go port that is compiled in

Credits
  SourceAFIS algorithm: Robert Vazan (https://sourceafis.machinezoo.com)
  Go port (unofficial):  https://github.com/jtejido/go-sourceafis   commit 5283fa89107554585f429b9f0900c332935a25e6
  wasm_exec.cjs:         The Go Authors (BSD-style licence, notice kept in the file header)

Integrity
  matcher.wasm sha256 = b03cba6f412578ebe1e1f2f8718bfd0ac189c6752203233947afb93d8d4690c3

How it scores
  Higher = more similar. In the library's own sample: same finger ~232, different finger ~2.
  FP_MATCH_THRESHOLD (in .env) is the cut-off. Start at 40 and tune with real scans.

Rebuilding (only if you ever need to; I only built it on Linux)
  1. Install Go 1.22+
  2. git clone https://github.com/jtejido/go-sourceafis && cd go-sourceafis && git checkout 5283fa89107554585f429b9f0900c332935a25e6
  3. mkdir fpmatcher && copy source/main.go into it
  4. GOOS=js GOARCH=wasm go build -ldflags="-s -w" -o matcher.wasm ./fpmatcher
  5. copy "$(go env GOROOT)/misc/wasm/wasm_exec.js" to wasm_exec.cjs   (same Go version as step 4)
