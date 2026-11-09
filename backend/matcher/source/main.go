//go:build js && wasm

// fpmatcher — compiles to WebAssembly and exposes ONE function to Node.js:
//
//   fpMatch(probeBytes: Uint8Array, candidateBytes: Uint8Array)
//       -> { score: number } | { error: string }
//
// Both inputs are PNG (or JPEG) fingerprint images. The score is a SourceAFIS
// similarity score: higher = more similar. Typical threshold to start from: 40.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"syscall/js"

	"github.com/jtejido/sourceafis"
	"github.com/jtejido/sourceafis/config"
	"github.com/jtejido/sourceafis/templates"
)

// silent turns off SourceAFIS "transparency" logging (debug data we don't need).
type silent struct{}

func (silent) Accepts(string) bool                  { return false }
func (silent) Accept(string, string, []byte) error { return nil }

const maxCache = 2000

var (
	logger  *sourceafis.DefaultTransparencyLogger
	creator *sourceafis.TemplateCreator
	// Template extraction is the slow part, so we cache templates by image hash.
	// An enrolled voter's image is then processed once, not on every verification.
	cache = map[string]*templates.SearchTemplate{}
)

func templateFor(data []byte) (*templates.SearchTemplate, error) {
	sum := sha256.Sum256(data)
	key := hex.EncodeToString(sum[:])
	if t, ok := cache[key]; ok {
		return t, nil
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("cannot decode image: %w", err)
	}
	// U.are.U 4500 is a 500 dpi sensor.
	fimg, err := sourceafis.NewFromImage(img, sourceafis.WithResolution(500))
	if err != nil {
		return nil, err
	}
	t, err := creator.Template(fimg)
	if err != nil {
		return nil, err
	}
	if len(cache) >= maxCache {
		cache = map[string]*templates.SearchTemplate{}
	}
	cache[key] = t
	return t, nil
}

func fail(msg string) map[string]any { return map[string]any{"error": msg} }

func toBytes(v js.Value) []byte {
	b := make([]byte, v.Get("length").Int())
	js.CopyBytesToGo(b, v)
	return b
}

func match(this js.Value, args []js.Value) (out any) {
	// A panic inside Go-WASM would kill the whole module, so convert it to an error.
	defer func() {
		if r := recover(); r != nil {
			out = fail(fmt.Sprintf("internal error: %v", r))
		}
	}()
	if len(args) != 2 {
		return fail("fpMatch needs exactly 2 arguments")
	}
	probe, err := templateFor(toBytes(args[0]))
	if err != nil {
		return fail("probe: " + err.Error())
	}
	candidate, err := templateFor(toBytes(args[1]))
	if err != nil {
		return fail("candidate: " + err.Error())
	}
	m, err := sourceafis.NewMatcher(logger, probe)
	if err != nil {
		return fail(err.Error())
	}
	return map[string]any{"score": m.Match(context.Background(), candidate)}
}

func main() {
	config.LoadDefaultConfig()
	config.Config.Workers = 1 // WebAssembly is single-threaded
	logger = sourceafis.NewTransparencyLogger(silent{})
	creator = sourceafis.NewTemplateCreator(logger)

	js.Global().Set("fpMatch", js.FuncOf(match))
	select {} // keep the module alive so Node can call fpMatch
}
