package tools

import (
	"fmt"
	"html"
	"math"
	"regexp"
	"strconv"
	"strings"
)

// RenderEngineeringSVG renders textbook-grade control signal flow graphs (sfg),
// control engineering block diagrams (block), and mechanical / electromechanical
// hybrid diagrams (mechanics) directly to crisp standalone SVG in pure Go.
func RenderEngineeringSVG(engine, code, theme string) (string, error) {
	switch engine {
	case "sfg":
		return renderSignalFlowSVG(code, theme)
	case "block":
		return renderControlBlockSVG(code, theme)
	case "mechanics", "circuit":
		return renderMechanicsSVG(code, theme)
	case "chemistry":
		return renderChemistrySVG(code, theme)
	case "geology":
		return renderGeologySVG(code, theme)
	case "draw":
		return renderDrawSVG(code, theme)
	case "geometry":
		return renderGeometrySVG(code, theme)
	case "plot3d", "vectorfield", "mathplot_py":
		return renderMathFieldSVG(engine, code, theme)
	default:
		return "", fmt.Errorf("unknown engineering engine: %s", engine)
	}
}

type engPalette struct {
	bg     string
	ink    string
	accent string
	muted  string
	boxBg  string
}

func getEngPalette(theme string) engPalette {
	// Technical control/mechanics figures read crisply on paper white or deep slate
	if theme == "dark" {
		return engPalette{
			bg:     "#0b1e29",
			ink:    "#edf2f5",
			accent: "#e7c873",
			muted:  "#93aab8",
			boxBg:  "#102a38",
		}
	}
	return engPalette{
		bg:     "#ffffff",
		ink:    "#111827",
		accent: "#9b7421",
		muted:  "#4b5563",
		boxBg:  "#faf8f2",
	}
}

func isLightCanvasHex(raw string) bool {
	s := strings.TrimSpace(strings.ToLower(raw))
	switch s {
	case "white", "#fff", "#ffffff":
		return true
	case "black", "#000", "#000000", "transparent", "":
		return false
	}
	if !strings.HasPrefix(s, "#") {
		return false
	}
	h := s[1:]
	var r, g, b int
	switch len(h) {
	case 3:
		_, err := fmt.Sscanf(h, "%1x%1x%1x", &r, &g, &b)
		if err != nil {
			return false
		}
		r, g, b = r*17, g*17, b*17
	case 6:
		_, err := fmt.Sscanf(h, "%2x%2x%2x", &r, &g, &b)
		if err != nil {
			return false
		}
	default:
		return false
	}
	return 0.299*float64(r)+0.587*float64(g)+0.114*float64(b) >= 150
}

func resolveEffectiveEngPalette(theme, customBg string) engPalette {
	bg := strings.TrimSpace(customBg)
	if bg == "" || strings.EqualFold(bg, "transparent") {
		return getEngPalette(theme)
	}
	if isLightCanvasHex(bg) {
		return getEngPalette("light")
	}
	return getEngPalette("dark")
}

var engLatexMacros = map[string]string{
	"alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε",
	"zeta": "ζ", "eta": "η", "theta": "θ", "vartheta": "ϑ", "iota": "ι", "kappa": "κ",
	"lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "rho": "ρ", "sigma": "σ",
	"tau": "τ", "upsilon": "υ", "phi": "φ", "varphi": "φ", "chi": "χ", "psi": "ψ", "omega": "ω",
	"Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π",
	"Sigma": "Σ", "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω",
	"infty": "∞", "cdot": "·", "times": "×", "div": "÷", "pm": "±", "mp": "∓",
	"leq": "≤", "le": "≤", "geq": "≥", "ge": "≥", "neq": "≠", "ne": "≠", "approx": "≈",
	"equiv": "≡", "propto": "∝", "partial": "∂", "nabla": "∇", "sum": "∑", "prod": "∏",
	"int": "∫", "rightarrow": "→", "to": "→", "leftarrow": "←", "leftrightarrow": "↔",
	"Rightarrow": "⇒", "Leftarrow": "⇐", "uparrow": "↑", "downarrow": "↓",
	"rightleftharpoons": "⇌", "circ": "°", "degree": "°", "prime": "′", "ell": "ℓ",
}

func readBraceGroupRunes(r []rune, start int) (string, int, bool) {
	if start >= len(r) || r[start] != '{' {
		return "", start, false
	}
	depth := 0
	for i := start; i < len(r); i++ {
		if r[i] == '{' {
			depth++
		} else if r[i] == '}' {
			depth--
			if depth == 0 {
				return string(r[start+1 : i]), i + 1, true
			}
		}
	}
	return "", start, false
}

func renderLatexInlineTokensGo(expr string) string {
	r := []rune(expr)
	var out strings.Builder
	for i := 0; i < len(r); {
		ch := r[i]
		if (ch == '_' || ch == '^') && i+1 < len(r) {
			shift := "sub"
			if ch == '^' {
				shift = "super"
			}
			if grp, nextIdx, ok := readBraceGroupRunes(r, i+1); ok {
				out.WriteString(fmt.Sprintf(`<tspan baseline-shift="%s" font-size="72%%">%s</tspan>`, shift, renderLatexInlineTokensGo(grp)))
				i = nextIdx
				continue
			}
			end := i + 1
			if r[end] == '\\' {
				end++
				for end < len(r) && ((r[end] >= 'A' && r[end] <= 'Z') || (r[end] >= 'a' && r[end] <= 'z')) {
					end++
				}
			} else {
				for end < len(r) && end-(i+1) < 12 && ((r[end] >= 'A' && r[end] <= 'Z') || (r[end] >= 'a' && r[end] <= 'z') || (r[end] >= '0' && r[end] <= '9') || r[end] == '+' || r[end] == '-') {
					end++
				}
			}
			if end > i+1 {
				out.WriteString(fmt.Sprintf(`<tspan baseline-shift="%s" font-size="72%%">%s</tspan>`, shift, renderLatexInlineTokensGo(string(r[i+1:end]))))
				i = end
				continue
			}
		}
		if ch == '\\' && i+1 < len(r) {
			nx := r[i+1]
			if nx == ',' || nx == ':' || nx == ';' || nx == ' ' {
				out.WriteByte(' ')
				i += 2
				continue
			}
			if string(r[i+1:]) == "quad" || (i+5 <= len(r) && string(r[i+1:i+5]) == "quad") {
				out.WriteString("  ")
				i += 5
				continue
			}
			endCmd := i + 1
			for endCmd < len(r) && ((r[endCmd] >= 'A' && r[endCmd] <= 'Z') || (r[endCmd] >= 'a' && r[endCmd] <= 'z')) {
				endCmd++
			}
			if endCmd > i+1 {
				cmd := string(r[i+1 : endCmd])
				pos := endCmd
				for pos < len(r) && r[pos] == ' ' {
					pos++
				}
				if cmd == "frac" || cmd == "dfrac" || cmd == "tfrac" {
					if g1, p1, ok1 := readBraceGroupRunes(r, pos); ok1 {
						for p1 < len(r) && r[p1] == ' ' {
							p1++
						}
						if g2, p2, ok2 := readBraceGroupRunes(r, p1); ok2 {
							out.WriteString(renderLatexInlineTokensGo(g1) + "/" + renderLatexInlineTokensGo(g2))
							i = p2
							continue
						}
					}
				}
				if cmd == "sqrt" {
					if g1, p1, ok := readBraceGroupRunes(r, pos); ok {
						out.WriteString("√(" + renderLatexInlineTokensGo(g1) + ")")
						i = p1
						continue
					}
				}
				if cmd == "text" || cmd == "mathrm" || cmd == "mathbf" || cmd == "textbf" || cmd == "vec" || cmd == "hat" || cmd == "bar" || cmd == "dot" {
					if g1, p1, ok := readBraceGroupRunes(r, pos); ok {
						inner := renderLatexInlineTokensGo(g1)
						switch cmd {
						case "mathbf", "textbf":
							out.WriteString(`<tspan font-weight="bold" font-style="normal">` + inner + `</tspan>`)
						case "text", "mathrm":
							out.WriteString(`<tspan font-style="normal">` + inner + `</tspan>`)
						case "vec":
							out.WriteString(inner + "&#x20d7;")
						case "hat":
							out.WriteString(inner + "&#x0302;")
						case "bar":
							out.WriteString(inner + "&#x0304;")
						default:
							out.WriteString(inner + "&#x0307;")
						}
						i = p1
						continue
					}
				}
				if sym, ok := engLatexMacros[cmd]; ok {
					out.WriteString(html.EscapeString(sym))
					i = endCmd
					continue
				}
			}
		}
		if ch == '{' {
			if grp, nextIdx, ok := readBraceGroupRunes(r, i); ok {
				out.WriteString(renderLatexInlineTokensGo(grp))
				i = nextIdx
				continue
			}
		}
		out.WriteString(html.EscapeString(string(ch)))
		i++
	}
	return out.String()
}

var (
	reEngMathDelim = regexp.MustCompile(`\$([^$\n]+)\$|\\\((.+?)\\\)`)
	reEngInlineCd  = regexp.MustCompile("`([^`\\n]+)`")
	reEngBoldSpan  = regexp.MustCompile(`\*\*([^*\n]+)\*\*`)
	reEngItalSpan  = regexp.MustCompile(`\*([^*\n]+)\*`)
)

// formatMathSVG renders Markdown (**bold**, *italic*, `code`) + LaTeX ($...$, \frac, Greek symbols,
// sub/superscripts) into SVG <tspan> markup matching the TypeScript renderer.
func formatMathSVG(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	var tokens []string
	masked := reEngMathDelim.ReplaceAllStringFunc(s, func(m string) string {
		inner := strings.TrimPrefix(strings.TrimSuffix(m, "$"), "$")
		if strings.HasPrefix(inner, `\(`) && strings.HasSuffix(inner, `\)`) {
			inner = inner[2 : len(inner)-2]
		}
		idx := len(tokens)
		tokens = append(tokens, renderLatexInlineTokensGo(strings.TrimSpace(inner)))
		return fmt.Sprintf("\x00M%d\x00", idx)
	})
	masked = reEngInlineCd.ReplaceAllStringFunc(masked, func(m string) string {
		inner := m[1 : len(m)-1]
		idx := len(tokens)
		tokens = append(tokens, `<tspan font-family="monospace" font-style="normal" font-size="90%">`+html.EscapeString(inner)+`</tspan>`)
		return fmt.Sprintf("\x00M%d\x00", idx)
	})
	masked = reEngBoldSpan.ReplaceAllStringFunc(masked, func(m string) string {
		inner := m[2 : len(m)-2]
		idx := len(tokens)
		tokens = append(tokens, `<tspan font-weight="bold" font-style="normal">`+renderLatexInlineTokensGo(inner)+`</tspan>`)
		return fmt.Sprintf("\x00M%d\x00", idx)
	})
	masked = reEngItalSpan.ReplaceAllStringFunc(masked, func(m string) string {
		inner := m[1 : len(m)-1]
		idx := len(tokens)
		tokens = append(tokens, `<tspan font-style="italic">`+renderLatexInlineTokensGo(inner)+`</tspan>`)
		return fmt.Sprintf("\x00M%d\x00", idx)
	})

	rendered := renderLatexInlineTokensGo(masked)
	for idx, tok := range tokens {
		rendered = strings.ReplaceAll(rendered, fmt.Sprintf("\x00M%d\x00", idx), tok)
	}
	return rendered
}

// --- 1. Signal Flow Graph (Mason's Gain Formula) ---

type sfgEdge struct {
	from  string
	to    string
	label string
	side  string // auto | top | bottom
}

func renderSignalFlowSVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var title, caption string
	var nodes []string
	nodeSet := map[string]bool{}
	var edges []sfgEdge

	addNode := func(n string) {
		n = strings.TrimSpace(n)
		if n != "" && !nodeSet[n] {
			nodeSet[n] = true
			nodes = append(nodes, n)
		}
	}

	for _, rawLine := range strings.Split(code, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "//") {
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "title:") {
			title = strings.TrimSpace(line[6:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "caption:") {
			caption = strings.TrimSpace(line[8:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "footer:") {
			caption = strings.TrimSpace(line[7:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "nodes:") {
			for _, n := range strings.Split(line[6:], ",") {
				addNode(n)
			}
			continue
		}
		if idx := strings.Index(line, "->"); idx > 0 {
			from := strings.TrimSpace(line[:idx])
			rest := strings.TrimSpace(line[idx+2:])
			to := rest
			label := "1"
			side := "auto"
			if cIdx := strings.Index(rest, ":"); cIdx >= 0 {
				to = strings.TrimSpace(rest[:cIdx])
				after := strings.TrimSpace(rest[cIdx+1:])
				if pIdx := strings.Index(after, "|"); pIdx >= 0 {
					label = strings.TrimSpace(after[:pIdx])
					side = strings.ToLower(strings.TrimSpace(after[pIdx+1:]))
				} else {
					label = after
				}
			}
			addNode(from)
			addNode(to)
			edges = append(edges, sfgEdge{from: from, to: to, label: label, side: side})
		}
	}

	if len(nodes) < 2 {
		return "", fmt.Errorf("信号流图至少需要 2 个节点（例如: R(s) -> x1: G_1）")
	}

	nodeIdx := map[string]int{}
	for i, n := range nodes {
		nodeIdx[n] = i
	}

	step := 96.0
	marginX := 58.0
	maxTopSpan := 1
	maxBotSpan := 1
	for _, e := range edges {
		i1, i2 := nodeIdx[e.from], nodeIdx[e.to]
		span := int(math.Abs(float64(i2 - i1)))
		side := e.side
		if side == "auto" {
			if i2 < i1 {
				side = "bottom"
			} else if span > 1 {
				side = "top"
			}
		}
		if side == "top" && span > maxTopSpan {
			maxTopSpan = span
		}
		if side == "bottom" && span > maxBotSpan {
			maxBotSpan = span
		}
	}

	topSpace := 54.0 + float64(maxTopSpan)*22.0
	if title != "" {
		topSpace += 24.0
	}
	botSpace := 54.0 + float64(maxBotSpan)*22.0
	if caption != "" {
		botSpace += 24.0
	}
	baseY := topSpace
	w := marginX*2 + float64(len(nodes)-1)*step
	h := baseY + botSpace

	var svg strings.Builder
	svg.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %.0f %.0f" width="%.0f" height="%.0f" font-family="Times New Roman, Noto Serif SC, serif">`, w, h, w, h))
	svg.WriteString(fmt.Sprintf(`<rect width="100%%" height="100%%" fill="%s" rx="8"/>`, pal.bg))
	if title != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="26" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, w/2, pal.ink, formatMathSVG(title)))
	}

	// Draw edges
	for _, e := range edges {
		i1, i2 := nodeIdx[e.from], nodeIdx[e.to]
		x1 := marginX + float64(i1)*step
		x2 := marginX + float64(i2)*step
		span := int(math.Abs(float64(i2 - i1)))
		side := e.side
		if side == "auto" {
			if i2 < i1 {
				side = "bottom"
			} else if span > 1 {
				side = "top"
			} else {
				side = "line"
			}
		}

		if side == "line" && span == 1 {
			svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, x1, baseY, x2, baseY, pal.ink))
			midX := (x1 + x2) / 2
			dir := 1.0
			if x2 < x1 {
				dir = -1.0
			}
			svg.WriteString(svgArrowHead(midX, baseY, dir, 0, pal.ink))
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, midX, baseY-10, pal.ink, formatMathSVG(e.label)))
		} else {
			if side == "line" {
				side = "top"
			}
			arcH := 34.0 + float64(span)*24.0
			if span == 0 {
				// Self-loop
				arcH = 44.0
				ctrlY := baseY - arcH
				if side == "bottom" {
					ctrlY = baseY + arcH
				}
				svg.WriteString(fmt.Sprintf(`<path d="M %.1f %.1f C %.1f %.1f, %.1f %.1f, %.1f %.1f" fill="none" stroke="%s" stroke-width="1.6"/>`,
					x1, baseY, x1-28, ctrlY, x1+28, ctrlY, x1, baseY, pal.ink))
				labelY := baseY - arcH*0.85
				if side == "bottom" {
					labelY = baseY + arcH*0.95
				}
				svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13.5" font-style="italic">%s</text>`, x1, labelY, pal.ink, formatMathSVG(e.label)))
				continue
			}

			sign := -1.0
			if side == "bottom" {
				sign = 1.0
			}
			midX := (x1 + x2) / 2
			ctrlY := baseY + sign*arcH
			svg.WriteString(fmt.Sprintf(`<path d="M %.1f %.1f Q %.1f %.1f %.1f %.1f" fill="none" stroke="%s" stroke-width="1.6"/>`,
				x1, baseY, midX, ctrlY, x2, baseY, pal.ink))

			// Quadratic Bezier midpoint at t=0.5: y = 0.5*baseY + 0.5*ctrlY
			peakY := 0.5*baseY + 0.5*ctrlY
			dir := 1.0
			if x2 < x1 {
				dir = -1.0
			}
			svg.WriteString(svgArrowHead(midX, peakY, dir, 0, pal.ink))
			lblY := peakY - 9
			if sign > 0 {
				lblY = peakY + 17
			}
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, midX, lblY, pal.ink, formatMathSVG(e.label)))
		}
	}

	// Draw nodes on top of edges
	for i, n := range nodes {
		x := marginX + float64(i)*step
		svg.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="4.5" fill="%s" stroke="%s" stroke-width="1.8"/>`, x, baseY, pal.bg, pal.ink))
		// Label endpoint R(s)/Y(s) cleanly above node, internal nodes x_i subtly below/above
		lblY := baseY - 14
		if i > 0 && i < len(nodes)-1 {
			lblY = baseY + 18
		}
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13" font-style="italic">%s</text>`, x, lblY, pal.muted, formatMathSVG(n)))
	}
	if caption != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, w/2, h-10, pal.muted, formatMathSVG(caption)))
	}

	svg.WriteString(`</svg>`)
	return svg.String(), nil
}

// --- 2. Control Engineering Block Diagram ---

type blkNode struct {
	id    string
	kind  string // io | sum | box | dot
	label string
	col   float64
	row   float64
}

type blkConn struct {
	from  string
	to    string
	label string
	sign  string // + | -
}

func renderControlBlockSVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var title, caption string
	nodes := map[string]*blkNode{}
	var order []string
	var conns []blkConn

	ensureNode := func(id, kind, label string, col, row float64) {
		if _, ok := nodes[id]; !ok {
			nodes[id] = &blkNode{id: id, kind: kind, label: label, col: col, row: row}
			order = append(order, id)
		}
	}

	autoCol := 0.0
	for _, rawLine := range strings.Split(code, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "//") {
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "title:") {
			title = strings.TrimSpace(line[6:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "caption:") {
			caption = strings.TrimSpace(line[8:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "footer:") {
			caption = strings.TrimSpace(line[7:])
			continue
		}
		// Node declaration: id: kind [label] @(col,row)
		if !strings.Contains(line, "->") && strings.Contains(line, ":") {
			idx := strings.Index(line, ":")
			id := strings.TrimSpace(line[:idx])
			spec := strings.TrimSpace(line[idx+1:])
			col, row := autoCol, 0.0
			if atIdx := strings.Index(spec, "@("); atIdx >= 0 {
				coordStr := strings.TrimSuffix(strings.TrimSpace(spec[atIdx+2:]), ")")
				parts := strings.Split(coordStr, ",")
				if len(parts) == 2 {
					if c, err := strconv.ParseFloat(strings.TrimSpace(parts[0]), 64); err == nil {
						col = c
					}
					if r, err := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64); err == nil {
						row = r
					}
				}
				spec = strings.TrimSpace(spec[:atIdx])
			} else {
				autoCol += 1
			}
			kind := "box"
			label := id
			fields := strings.SplitN(spec, " ", 2)
			k := strings.ToLower(fields[0])
			if k == "sum" || k == "io" || k == "dot" || k == "box" {
				kind = k
				if len(fields) == 2 {
					label = strings.TrimSpace(fields[1])
				} else if k == "sum" || k == "dot" {
					label = ""
				}
			} else {
				label = spec
			}
			ensureNode(id, kind, label, col, row)
			continue
		}

		// Connection: A -> B [: label] [| + / -]
		if idx := strings.Index(line, "->"); idx > 0 {
			from := strings.TrimSpace(line[:idx])
			rest := strings.TrimSpace(line[idx+2:])
			to := rest
			label := ""
			sign := ""
			if pIdx := strings.Index(rest, "|"); pIdx >= 0 {
				sign = strings.TrimSpace(rest[pIdx+1:])
				rest = strings.TrimSpace(rest[:pIdx])
			}
			if cIdx := strings.Index(rest, ":"); cIdx >= 0 {
				to = strings.TrimSpace(rest[:cIdx])
				label = strings.TrimSpace(rest[cIdx+1:])
			} else {
				to = rest
			}
			if _, ok := nodes[from]; !ok {
				ensureNode(from, "box", from, autoCol, 0)
				autoCol += 1
			}
			if _, ok := nodes[to]; !ok {
				ensureNode(to, "box", to, autoCol, 0)
				autoCol += 1
			}
			conns = append(conns, blkConn{from: from, to: to, label: label, sign: sign})
		}
	}

	if len(nodes) == 0 {
		return "", fmt.Errorf("方框图为空")
	}

	minCol, maxCol := 1e9, -1e9
	minRow, maxRow := 1e9, -1e9
	for _, n := range nodes {
		if n.col < minCol {
			minCol = n.col
		}
		if n.col > maxCol {
			maxCol = n.col
		}
		if n.row < minRow {
			minRow = n.row
		}
		if n.row > maxRow {
			maxRow = n.row
		}
	}

	cellW := 102.0
	cellH := 74.0
	padX := 58.0
	padY := 48.0
	if title != "" {
		padY += 20.0
	}

	posOf := func(n *blkNode) (float64, float64) {
		return padX + (n.col-minCol)*cellW, padY + (n.row-minRow)*cellH
	}

	w := padX*2 + (maxCol-minCol)*cellW
	h := padY + 46 + (maxRow-minRow)*cellH
	if caption != "" {
		h += 24
	}

	var svg strings.Builder
	svg.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %.0f %.0f" width="%.0f" height="%.0f" font-family="Times New Roman, Noto Serif SC, sans-serif">`, w, h, w, h))
	svg.WriteString(fmt.Sprintf(`<rect width="100%%" height="100%%" fill="%s" rx="8"/>`, pal.bg))
	if title != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="25" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, w/2, pal.ink, formatMathSVG(title)))
	}

	portRadius := func(n *blkNode) (rx, ry float64) {
		switch n.kind {
		case "sum":
			return 13, 13
		case "dot":
			return 3, 3
		case "io":
			return 10, 10
		default:
			return 28, 17
		}
	}

	// Draw orthogonal connectors
	for _, c := range conns {
		a, b := nodes[c.from], nodes[c.to]
		if a == nil || b == nil {
			continue
		}
		ax, ay := posOf(a)
		bx, by := posOf(b)
		arx, ary := portRadius(a)
		brx, bry := portRadius(b)

		var sx, sy, ex, ey, dirX, dirY float64
		if math.Abs(ay-by) < 1e-3 {
			// Same row
			if bx >= ax {
				sx, sy = ax+arx, ay
				ex, ey = bx-brx, by
				dirX, dirY = 1, 0
			} else {
				sx, sy = ax-arx, ay
				ex, ey = bx+brx, by
				dirX, dirY = -1, 0
			}
			svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, sx, sy, ex, ey, pal.ink))
		} else if math.Abs(ax-bx) < 1e-3 {
			// Same column
			if by >= ay {
				sx, sy = ax, ay+ary
				ex, ey = bx, by-bry
				dirX, dirY = 0, 1
			} else {
				sx, sy = ax, ay-ary
				ex, ey = bx, by+bry
				dirX, dirY = 0, -1
			}
			svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, sx, sy, ex, ey, pal.ink))
		} else if a.kind == "dot" {
			// Branch off vertically from take-off dot then horizontally to target block
			sx, sy = ax, ay
			if bx >= ax {
				ex, ey = bx-brx, by
				dirX, dirY = 1, 0
			} else {
				ex, ey = bx+brx, by
				dirX, dirY = -1, 0
			}
			svg.WriteString(fmt.Sprintf(`<polyline points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.6"/>`, sx, sy, sx, ey, ex, ey, pal.ink))
		} else {
			// Leave horizontally from source, enter vertically into summing junction/target
			if bx >= ax {
				sx, sy = ax+arx, ay
			} else {
				sx, sy = ax-arx, ay
			}
			if by >= ay {
				ex, ey = bx, by-bry
				dirX, dirY = 0, 1
			} else {
				ex, ey = bx, by+bry
				dirX, dirY = 0, -1
			}
			svg.WriteString(fmt.Sprintf(`<polyline points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.6"/>`, sx, sy, ex, sy, ex, ey, pal.ink))
		}

		svg.WriteString(svgArrowHead(ex, ey, dirX, dirY, pal.ink))
		if c.sign != "" {
			lx := ex - dirX*12 + dirY*11
			ly := ey - dirY*10 - dirX*11 + 4
			if dirX != 0 {
				ly = ey - 9
			}
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13" font-weight="bold">%s</text>`, lx, ly, pal.ink, html.EscapeString(c.sign)))
		}
		if c.label != "" {
			mx, my := (sx+ex)/2, (sy+ey)/2-7
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, mx, my, pal.muted, formatMathSVG(c.label)))
		}
	}

	// Draw nodes
	for _, id := range order {
		n := nodes[id]
		x, y := posOf(n)
		switch n.kind {
		case "box":
			svg.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="56" height="34" rx="2" fill="%s" stroke="%s" stroke-width="1.8"/>`, x-28, y-17, pal.boxBg, pal.ink))
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, x, y+5, pal.ink, formatMathSVG(n.label)))
		case "sum":
			svg.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="13" fill="%s" stroke="%s" stroke-width="1.8"/>`, x, y, pal.boxBg, pal.ink))
			r := 9.2
			svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, x-r, y-r, x+r, y+r, pal.ink))
			svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, x-r, y+r, x+r, y-r, pal.ink))
		case "dot":
			svg.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="3.2" fill="%s"/>`, x, y, pal.ink))
		case "io":
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14.5" font-style="italic" font-weight="bold">%s</text>`, x, y+5, pal.ink, formatMathSVG(n.label)))
		}
	}
	if caption != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, w/2, h-10, pal.muted, formatMathSVG(caption)))
	}

	svg.WriteString(`</svg>`)
	return svg.String(), nil
}

// --- 3. Mechanical & Electromechanical Hybrid Systems ---

func renderMechanicsSVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var title, caption string
	var elems []string
	hasBounds := false
	minX, maxX := 0.0, 240.0
	minY, maxY := 0.0, 140.0

	expandBounds := func(x, y float64) {
		if !hasBounds {
			minX, maxX = x-48, x+48
			minY, maxY = y-42, y+42
			hasBounds = true
			return
		}
		if x-48 < minX {
			minX = x - 48
		}
		if x+48 > maxX {
			maxX = x + 48
		}
		if y-42 < minY {
			minY = y - 42
		}
		if y+42 > maxY {
			maxY = y + 42
		}
	}

	parsePair := func(s string) (float64, float64, bool) {
		parts := strings.Split(strings.Trim(s, "() "), ",")
		if len(parts) != 2 {
			return 0, 0, false
		}
		x, e1 := strconv.ParseFloat(strings.TrimSpace(parts[0]), 64)
		y, e2 := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64)
		return x, y, e1 == nil && e2 == nil
	}

	hasFlag := func(flags []string, f string) bool {
		for _, fl := range flags {
			if fl == f {
				return true
			}
		}
		return false
	}

	numFlag := func(flags []string, key string) (float64, bool) {
		prefix := strings.ToLower(key) + "="
		for _, fl := range flags {
			if strings.HasPrefix(fl, prefix) {
				if v, err := strconv.ParseFloat(strings.TrimSpace(fl[len(prefix):]), 64); err == nil && !math.IsNaN(v) {
					return v, true
				}
			}
		}
		return 0, false
	}

	for _, rawLine := range strings.Split(code, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "//") {
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "title:") {
			title = strings.TrimSpace(line[6:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "caption:") {
			caption = strings.TrimSpace(line[8:])
			continue
		}
		if strings.HasPrefix(strings.ToLower(line), "footer:") {
			caption = strings.TrimSpace(line[7:])
			continue
		}
		parts := strings.Fields(line)
		if len(parts) < 2 {
			continue
		}
		cmd := strings.ToLower(parts[0])
		rest := strings.TrimSpace(line[len(parts[0]):])
		label := ""
		var flags []string
		appendFlagChunk := func(chunk string) {
			for _, sub := range strings.Split(chunk, ",") {
				if t := strings.ToLower(strings.TrimSpace(sub)); t != "" {
					flags = append(flags, t)
				}
			}
		}
		if cIdx := strings.Index(rest, ":"); cIdx >= 0 {
			right := strings.TrimSpace(rest[cIdx+1:])
			rest = strings.TrimSpace(rest[:cIdx])
			rSegs := strings.Split(right, "|")
			label = strings.TrimSpace(rSegs[0])
			for _, f := range rSegs[1:] {
				appendFlagChunk(f)
			}
		} else if pIdx := strings.Index(rest, "|"); pIdx >= 0 {
			rSegs := strings.Split(rest[pIdx+1:], "|")
			rest = strings.TrimSpace(rest[:pIdx])
			for _, f := range rSegs {
				appendFlagChunk(f)
			}
		}

		ldist, hasLDist := numFlag(flags, "ldist")
		if !hasLDist {
			ldist, hasLDist = numFlag(flags, "dist")
		}
		dOr := func(def float64) float64 {
			if hasLDist && ldist > 0 {
				return ldist
			}
			return def
		}
		customBody, _ := numFlag(flags, "body")
		customPos, _ := numFlag(flags, "pos")

		switch cmd {
		case "ceiling", "ground":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>`, x1, y1, x2, y2, pal.ink))
					tickDir := -8.0
					if cmd == "ground" {
						tickDir = 8.0
					}
					for hx := math.Min(x1, x2) + 4; hx <= math.Max(x1, x2)-4; hx += 10 {
						elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, hx, y1, hx-6, y1+tickDir, pal.ink))
					}
				}
			}
		case "spring", "resistor", "rbox", "resistor_box":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					useBox := cmd == "rbox" || cmd == "resistor_box" || hasFlag(flags, "box") || hasFlag(flags, "rect")
					var elemSVG string
					var mx, my float64
					if useBox {
						elemSVG, mx, my = drawResistorBox(x1, y1, x2, y2, pal.boxBg, pal.ink, customBody, customPos)
					} else {
						elemSVG, mx, my = drawZigzag(x1, y1, x2, y2, 7, 10, pal.ink, customBody, customPos)
					}
					elems = append(elems, elemSVG)
					if label != "" {
						vertical := math.Abs(x2-x1) < math.Abs(y2-y1)
						if vertical {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-style="italic">%s</text>`, mx+dOr(15), my+5, pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "inductor":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elemSVG, mx, my := drawCoils(x1, y1, x2, y2, 4, 8, pal.ink, customBody, customPos)
					elems = append(elems, elemSVG)
					if label != "" {
						if math.Abs(x2-x1) < math.Abs(y2-y1) {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-style="italic">%s</text>`, mx+dOr(15), my+5, pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "capacitor":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elemSVG, mx, my := drawCapacitor(x1, y1, x2, y2, pal.ink, customBody, customPos)
					elems = append(elems, elemSVG)
					if label != "" {
						if math.Abs(x2-x1) < math.Abs(y2-y1) {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-style="italic">%s</text>`, mx+dOr(15), my+5, pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "diode":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elemSVG, mx, my := drawDiode(x1, y1, x2, y2, pal.boxBg, pal.ink, customBody, customPos)
					elems = append(elems, elemSVG)
					if label != "" {
						if math.Abs(x2-x1) < math.Abs(y2-y1) {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-style="italic">%s</text>`, mx+dOr(15), my+5, pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "switch":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elemSVG, mx, my := drawSwitch(x1, y1, x2, y2, pal.bg, pal.ink, hasFlag(flags, "closed"), customBody, customPos)
					elems = append(elems, elemSVG)
					if label != "" {
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "damper":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elemSVG, mx, my := drawDamper(x1, y1, x2, y2, pal.ink, customBody, customPos)
					elems = append(elems, elemSVG)
					if label != "" {
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="end" fill="%s" font-size="14" font-style="italic">%s</text>`, mx-(dOr(15)+8), my+5, pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "mass", "network", "box", "rect":
			// mass/network/box (cx,cy) w h : label
			openP := strings.Index(rest, "(")
			closeP := strings.Index(rest, ")")
			if openP >= 0 && closeP > openP {
				cx, cy, ok := parsePair(rest[openP : closeP+1])
				dims := strings.Fields(rest[closeP+1:])
				mw, mh := 76.0, 40.0
				if len(dims) >= 2 {
					if v, err := strconv.ParseFloat(dims[0], 64); err == nil {
						mw = v
					}
					if v, err := strconv.ParseFloat(dims[1], 64); err == nil {
						mh = v
					}
				}
				if ok {
					expandBounds(cx-mw/2, cy-mh/2)
					expandBounds(cx+mw/2, cy+mh/2)
					rx := "2"
					if hasFlag(flags, "round") {
						rx = "8"
					}
					dash := ""
					if hasFlag(flags, "dashed") {
						dash = ` stroke-dasharray="5,4"`
					}
					elems = append(elems, fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%s" fill="%s" stroke="%s" stroke-width="2"%s/>`, cx-mw/2, cy-mh/2, mw, mh, rx, pal.boxBg, pal.ink, dash))
					if label != "" {
						yShift := 5.0
						if hasLDist {
							yShift = -ldist
						}
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="15" font-style="italic">%s</text>`, cx, cy+yShift, pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "circle":
			openP := strings.Index(rest, "(")
			closeP := strings.Index(rest, ")")
			if openP >= 0 && closeP > openP {
				cx, cy, ok := parsePair(rest[openP : closeP+1])
				rStr := strings.Fields(rest[closeP+1:])
				rad := 18.0
				if len(rStr) >= 1 {
					if v, err := strconv.ParseFloat(rStr[0], 64); err == nil && v > 0 {
						rad = v
					}
				}
				if ok {
					expandBounds(cx-rad, cy-rad)
					expandBounds(cx+rad, cy+rad)
					fillCol := "none"
					if hasFlag(flags, "fill") {
						fillCol = pal.boxBg
					}
					dash := ""
					if hasFlag(flags, "dashed") {
						dash = ` stroke-dasharray="5,4"`
					}
					elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1.8"%s/>`, cx, cy, rad, fillCol, pal.ink, dash))
					if label != "" {
						yShift := 5.0
						if hasLDist {
							yShift = -(rad + ldist*0.45)
						}
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, cx, cy+yShift, pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "wire", "line":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					sw := 1.8
					if hasFlag(flags, "thick") {
						sw = 2.6
					}
					dash := ""
					if hasFlag(flags, "dashed") {
						dash = ` stroke-dasharray="5,4"`
					}
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"%s/>`, x1, y1, x2, y2, pal.ink, sw, dash))
					if label != "" {
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13.5" font-style="italic">%s</text>`, (x1+x2)/2, (y1+y2)/2-dOr(15), pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "polyline":
			rawPts := strings.Split(rest, "->")
			var coords []string
			var lastX, lastY, prevX, prevY float64
			cnt := 0
			for _, seg := range rawPts {
				if x, y, ok := parsePair(seg); ok {
					expandBounds(x, y)
					coords = append(coords, fmt.Sprintf("%.1f,%.1f", x, y))
					prevX, prevY = lastX, lastY
					lastX, lastY = x, y
					cnt++
				}
			}
			if cnt >= 2 {
				dash := ""
				if hasFlag(flags, "dashed") {
					dash = ` stroke-dasharray="5,4"`
				}
				elems = append(elems, fmt.Sprintf(`<polyline points="%s" fill="none" stroke="%s" stroke-width="1.8" stroke-linejoin="round"%s/>`, strings.Join(coords, " "), pal.ink, dash))
				if hasFlag(flags, "arrow") {
					dx, dy := lastX-prevX, lastY-prevY
					if dist := math.Hypot(dx, dy); dist > 0 {
						elems = append(elems, svgArrowHead(lastX, lastY, dx/dist, dy/dist, pal.ink))
					}
				}
				if label != "" {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13.5" font-style="italic">%s</text>`, lastX+10, lastY-dOr(15), pal.ink, formatMathSVG(label)))
				}
			}
		case "arrow", "force", "disp":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					if cmd == "disp" {
						elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, x1-10, y1, x1+10, y1, pal.ink))
					}
					dash := ""
					if hasFlag(flags, "dashed") {
						dash = ` stroke-dasharray="5,4"`
					}
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"%s/>`, x1, y1, x2, y2, pal.ink, dash))
					dx, dy := x2-x1, y2-y1
					dist := math.Hypot(dx, dy)
					if dist > 0 {
						elems = append(elems, svgArrowHead(x2, y2, dx/dist, dy/dist, pal.ink))
						if hasFlag(flags, "both") {
							elems = append(elems, svgArrowHead(x1, y1, -dx/dist, -dy/dist, pal.ink))
						}
					}
					if label != "" {
						mx, my := (x1+x2)/2, (y1+y2)/2
						if math.Abs(dx) >= math.Abs(dy) {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
						} else if hasFlag(flags, "left") || x1 < 130 {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="end" fill="%s" font-size="14" font-style="italic">%s</text>`, mx-dOr(15), my+5, pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="14" font-style="italic">%s</text>`, mx+dOr(15), my+5, pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "iarrow", "current_arrow":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, x1, y1, x2, y2, pal.ink))
					dx, dy := x2-x1, y2-y1
					dist := math.Hypot(dx, dy)
					if dist > 0 {
						elems = append(elems, svgArrowHead(x2, y2, dx/dist, dy/dist, pal.ink))
					}
					if label != "" {
						if hasFlag(flags, "top") {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, (x1+x2)/2, (y1+y2)/2-dOr(15), pal.ink, formatMathSVG(label)))
						} else if hasFlag(flags, "bottom") {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, (x1+x2)/2, (y1+y2)/2+dOr(15)+4, pal.ink, formatMathSVG(label)))
						} else if math.Abs(dx) >= math.Abs(dy) {
							anchor := "start"
							lx := x2 + dOr(15)
							if dx < 0 {
								anchor = "end"
								lx = x2 - dOr(15)
							}
							expandBounds(lx, y2)
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="%s" fill="%s" font-size="14" font-style="italic">%s</text>`, lx, y2+4, anchor, pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="14" font-style="italic">%s</text>`, x2+dOr(15), (y1+y2)/2+4, pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "vbar", "uarrow", "dimarrow":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					dx, dy := x2-x1, y2-y1
					dist := math.Hypot(dx, dy)
					if dist > 0 {
						ux, uy := dx/dist, dy/dist
						px, py := -uy*10, ux*10
						elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>`, x1-px, y1-py, x1+px, y1+py, pal.ink))
						elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>`, x2-px, y2-py, x2+px, y2+py, pal.ink))
						elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5"/>`, x1, y1, x2, y2, pal.ink))
						elems = append(elems, svgArrowHead(x1, y1, -ux, -uy, pal.ink))
						elems = append(elems, svgArrowHead(x2, y2, ux, uy, pal.ink))
					}
					if label != "" {
						mx, my := (x1+x2)/2, (y1+y2)/2
						if math.Abs(dx) >= math.Abs(dy) {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, mx, my-dOr(15), pal.ink, formatMathSVG(label)))
						} else {
							elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="14" font-style="italic">%s</text>`, mx+dOr(15), my+4, pal.ink, formatMathSVG(label)))
						}
					}
				}
			}
		case "polarity":
			pts := strings.Split(rest, "->")
			if len(pts) == 2 {
				x1, y1, ok1 := parsePair(pts[0])
				x2, y2, ok2 := parsePair(pts[1])
				if ok1 && ok2 {
					expandBounds(x1, y1)
					expandBounds(x2, y2)
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13" font-weight="bold">+</text>`, x1, y1+4, pal.ink))
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-weight="bold">−</text>`, x2, y2+4, pal.ink))
					if label != "" {
						yOff := 4.0
						if hasLDist {
							yOff = -ldist + 10
						}
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, (x1+x2)/2, (y1+y2)/2+yOff, pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "voltage", "ac_source":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx-24, cy-16)
				expandBounds(cx+24, cy+16)
				elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="15" fill="%s" stroke="%s" stroke-width="1.8"/>`, cx, cy, pal.boxBg, pal.ink))
				if cmd == "ac_source" {
					elems = append(elems, fmt.Sprintf(`<path d="M %.1f %.1f Q %.1f %.1f %.1f %.1f T %.1f %.1f" fill="none" stroke="%s" stroke-width="1.5"/>`, cx-8, cy, cx-4, cy-7, cx, cy, cx+8, cy, pal.ink))
				} else {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12" font-weight="bold">+</text>`, cx, cy-4, pal.ink))
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13" font-weight="bold">−</text>`, cx, cy+11, pal.ink))
				}
				if label != "" {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="end" fill="%s" font-size="14" font-style="italic">%s</text>`, cx-(dOr(15)+8), cy+5, pal.ink, formatMathSVG(label)))
				}
			}
		case "current", "csource":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx-24, cy-16)
				expandBounds(cx+24, cy+16)
				elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="15" fill="%s" stroke="%s" stroke-width="1.8"/>`, cx, cy, pal.boxBg, pal.ink))
				if hasFlag(flags, "down") {
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, cx, cy-8, cx, cy+8, pal.ink))
					elems = append(elems, svgArrowHead(cx, cy+9, 0, 1, pal.ink))
				} else if hasFlag(flags, "left") {
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, cx+8, cy, cx-8, cy, pal.ink))
					elems = append(elems, svgArrowHead(cx-9, cy, -1, 0, pal.ink))
				} else if hasFlag(flags, "right") {
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, cx-8, cy, cx+8, cy, pal.ink))
					elems = append(elems, svgArrowHead(cx+9, cy, 1, 0, pal.ink))
				} else {
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, cx, cy+8, cx, cy-8, pal.ink))
					elems = append(elems, svgArrowHead(cx, cy-9, 0, -1, pal.ink))
				}
				if label != "" {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="end" fill="%s" font-size="14" font-style="italic">%s</text>`, cx-(dOr(15)+8), cy+5, pal.ink, formatMathSVG(label)))
				}
			}
		case "dep_source", "controlled":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx-24, cy-18)
				expandBounds(cx+24, cy+18)
				elems = append(elems, fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.8"/>`, cx, cy-17, cx+17, cy, cx, cy+17, cx-17, cy, pal.boxBg, pal.ink))
				if hasFlag(flags, "current") {
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5"/>`, cx, cy+7, cx, cy-7, pal.ink))
					elems = append(elems, svgArrowHead(cx, cy-8, 0, -1, pal.ink))
				} else {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="11" font-weight="bold">+</text>`, cx, cy-4, pal.ink))
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12" font-weight="bold">−</text>`, cx, cy+10, pal.ink))
				}
				if label != "" {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="13.5" font-style="italic">%s</text>`, cx+(dOr(15)+8), cy+5, pal.ink, formatMathSVG(label)))
				}
			}
		case "meter":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx-20, cy-16)
				expandBounds(cx+20, cy+16)
				elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="15" fill="%s" stroke="%s" stroke-width="1.8"/>`, cx, cy, pal.boxBg, pal.ink))
				sym := label
				if sym == "" {
					sym = "V"
				}
				elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-weight="bold">%s</text>`, cx, cy+5, pal.ink, formatMathSVG(sym)))
			}
		case "opamp":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx-35, cy-32)
				expandBounds(cx+35, cy+32)
				elems = append(elems, fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="56" height="60" fill="%s" stroke="%s" stroke-width="2"/>`,
					cx-28, cy-30, pal.boxBg, pal.ink))
				elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-weight="bold">−</text>`, cx-22, cy-8.5, pal.ink))
				elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-weight="bold">+</text>`, cx-22, cy+19.5, pal.ink))
				elems = append(elems, fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.5" stroke-linejoin="round"/>`,
					cx-5, cy-22, cx-5, cy-10, cx+6, cy-16, pal.ink))
				elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14">∞</text>`, cx+10, cy-11.5, pal.ink))
				if label != "" {
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12">%s</text>`, cx+2, cy+17, pal.ink, formatMathSVG(label)))
				}
			}
		case "earth":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx-16, cy)
				expandBounds(cx+16, cy+18)
				elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`, cx, cy, cx, cy+8, pal.ink))
				elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>`, cx-13, cy+8, cx+13, cy+8, pal.ink))
				elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`, cx-8, cy+13, cx+8, cy+13, pal.ink))
				elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, cx-3.5, cy+18, cx+3.5, cy+18, pal.ink))
			}
		case "terminal", "port", "open_node":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx, cy)
				elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="4.2" fill="%s" stroke="%s" stroke-width="1.8"/>`, cx, cy, pal.bg, pal.ink))
				if label != "" {
					d := dOr(15)
					tx, ty, anchor := cx+d*0.74, cy-d*0.68, "start"
					switch {
					case hasFlag(flags, "top"):
						tx, ty, anchor = cx, cy-d, "middle"
					case hasFlag(flags, "left"):
						tx, ty, anchor = cx-d, cy+4.5, "end"
					case hasFlag(flags, "right"):
						tx, ty, anchor = cx+d, cy+4.5, "start"
					case hasFlag(flags, "bottom"):
						tx, ty, anchor = cx, cy+d+6, "middle"
					case hasFlag(flags, "tl") || hasFlag(flags, "top-left"):
						tx, ty, anchor = cx-d*0.74, cy-d*0.68, "end"
					case hasFlag(flags, "bl") || hasFlag(flags, "bottom-left"):
						tx, ty, anchor = cx-d*0.74, cy+d*0.85, "end"
					case hasFlag(flags, "br") || hasFlag(flags, "bottom-right"):
						tx, ty, anchor = cx+d*0.74, cy+d*0.85, "start"
					}
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="%s" fill="%s" font-size="13.5" font-style="italic">%s</text>`, tx, ty, anchor, pal.ink, formatMathSVG(label)))
				}
			}
		case "node":
			if cx, cy, ok := parsePair(rest); ok {
				expandBounds(cx, cy)
				halo := ""
				if pal.bg == "#0b1e29" {
					halo = fmt.Sprintf(` stroke="%s" stroke-width="0.9"`, pal.ink)
				}
				elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="3.8" fill="#000000"%s/>`, cx, cy, halo))
				if label != "" {
					off := dOr(15)
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="13.5" font-style="italic">%s</text>`, cx+off*0.74, cy-off*0.68, pal.ink, formatMathSVG(label)))
				}
			}
		case "label":
			openP := strings.Index(rest, "(")
			closeP := strings.Index(rest, ")")
			if openP >= 0 && closeP > openP {
				if x, y, ok := parsePair(rest[openP : closeP+1]); ok {
					expandBounds(x, y)
					elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-style="italic">%s</text>`, x, y, pal.ink, formatMathSVG(label)))
				}
			}
		}
	}

	if len(elems) == 0 {
		return "", fmt.Errorf("未识别到有效的力学/电路绘图语句")
	}

	if maxX-minX < 200 {
		pad := (200 - (maxX - minX)) / 2
		minX -= pad
		maxX += pad
	}
	if maxY-minY < 110 {
		pad := (110 - (maxY - minY)) / 2
		minY -= pad
		maxY += pad
	}
	if title != "" {
		minY -= 26
	}
	if caption != "" {
		maxY += 26
	}
	vw := maxX - minX
	vh := maxY - minY
	var svg strings.Builder
	svg.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="%.0f %.0f %.0f %.0f" width="%.0f" height="%.0f" font-family="Times New Roman, Noto Serif SC, serif">`, minX, minY, vw, vh, vw, vh))
	svg.WriteString(fmt.Sprintf(`<rect x="%.0f" y="%.0f" width="%.0f" height="%.0f" fill="%s" rx="8"/>`, minX, minY, vw, vh, pal.bg))
	if title != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, (minX+maxX)/2, minY+22, pal.ink, formatMathSVG(title)))
	}
	for _, el := range elems {
		svg.WriteString(el)
	}
	if caption != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, (minX+maxX)/2, maxY-10, pal.muted, formatMathSVG(caption)))
	}
	svg.WriteString(`</svg>`)
	return svg.String(), nil
}

func svgArrowHead(x, y, ux, uy float64, color string) string {
	// Unit direction (ux, uy)
	size := 7.5
	halfW := 3.4
	bx := x - ux*size
	by := y - uy*size
	px := -uy * halfW
	py := ux * halfW
	return fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s"/>`,
		x, y, bx+px, by+py, bx-px, by-py, color)
}

type leadedSpanGo struct {
	l, ux, uy, px, py float64
	startDist         float64
	endDist           float64
	bodyLen           float64
	sx, sy            float64
	ex, ey            float64
	mx, my            float64
}

func computeLeadedSpanGo(x1, y1, x2, y2, defBody, minBody, customBody, customPos float64) (leadedSpanGo, bool) {
	dx, dy := x2-x1, y2-y1
	L := math.Hypot(dx, dy)
	if L < 10 {
		return leadedSpanGo{mx: (x1 + x2) / 2, my: (y1 + y2) / 2}, false
	}
	ux, uy := dx/L, dy/L
	px, py := -uy, ux
	rawBody := defBody
	if customBody > 0 {
		rawBody = customBody
	}
	bodyLen := math.Max(math.Min(minBody, L*0.72), math.Min(L-8, rawBody))
	posFrac := 0.5
	if customPos > 0 {
		posFrac = customPos
	}
	posFrac = math.Max(0.12, math.Min(0.88, posFrac))
	halfB := bodyLen / 2
	centerDist := L * posFrac
	minCenter := halfB + 4
	maxCenter := L - halfB - 4
	if minCenter <= maxCenter {
		centerDist = math.Max(minCenter, math.Min(maxCenter, centerDist))
	} else {
		centerDist = L / 2
	}
	sd := centerDist - halfB
	ed := centerDist + halfB
	return leadedSpanGo{
		l: L, ux: ux, uy: uy, px: px, py: py,
		startDist: sd, endDist: ed, bodyLen: bodyLen,
		sx: x1 + ux*sd, sy: y1 + uy*sd,
		ex: x1 + ux*ed, ey: y1 + uy*ed,
		mx: x1 + ux*centerDist, my: y1 + uy*centerDist,
	}, true
}

func drawZigzag(x1, y1, x2, y2 float64, peaks int, amp float64, color string, customBody, customPos float64) (string, float64, float64) {
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, math.Hypot(x2-x1, y2-y1)*0.6, 16, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	var pts []string
	pts = append(pts, fmt.Sprintf("%.1f,%.1f", x1, y1))
	pts = append(pts, fmt.Sprintf("%.1f,%.1f", sp.sx, sp.sy))
	steps := peaks * 2
	for i := 1; i < steps; i++ {
		t := sp.startDist + sp.bodyLen*float64(i)/float64(steps)
		sign := 1.0
		if i%2 == 0 {
			sign = -1.0
		}
		pts = append(pts, fmt.Sprintf("%.1f,%.1f", x1+sp.ux*t+sp.px*amp*sign, y1+sp.uy*t+sp.py*amp*sign))
	}
	pts = append(pts, fmt.Sprintf("%.1f,%.1f", sp.ex, sp.ey))
	pts = append(pts, fmt.Sprintf("%.1f,%.1f", x2, y2))
	return fmt.Sprintf(`<polyline points="%s" fill="none" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`, strings.Join(pts, " "), color), sp.mx, sp.my
}

func drawCoils(x1, y1, x2, y2 float64, turns int, r float64, color string, customBody, customPos float64) (string, float64, float64) {
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, math.Hypot(x2-x1, y2-y1)*0.56, 16, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	step := sp.bodyLen / float64(turns)
	var d strings.Builder
	d.WriteString(fmt.Sprintf("M %.1f %.1f L %.1f %.1f ", x1, y1, sp.sx, sp.sy))
	for i := 0; i < turns; i++ {
		nx := sp.sx + sp.ux*step*float64(i+1)
		ny := sp.sy + sp.uy*step*float64(i+1)
		cx := sp.sx + sp.ux*step*(float64(i)+0.5) - sp.uy*r*1.8
		cy := sp.sy + sp.uy*step*(float64(i)+0.5) + sp.ux*r*1.8
		d.WriteString(fmt.Sprintf("Q %.1f %.1f %.1f %.1f ", cx, cy, nx, ny))
	}
	d.WriteString(fmt.Sprintf("L %.1f %.1f L %.1f %.1f", sp.ex, sp.ey, x2, y2))
	return fmt.Sprintf(`<path d="%s" fill="none" stroke="%s" stroke-width="1.8"/>`, d.String(), color), sp.mx, sp.my
}

func drawCapacitor(x1, y1, x2, y2 float64, color string, customBody, customPos float64) (string, float64, float64) {
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, 9.0, 5.0, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	ppx, ppy := sp.px*13, sp.py*13
	return fmt.Sprintf(
		`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`,
		x1, y1, sp.sx, sp.sy, color,
		sp.sx-ppx, sp.sy-ppy, sp.sx+ppx, sp.sy+ppy, color,
		sp.ex-ppx, sp.ey-ppy, sp.ex+ppx, sp.ey+ppy, color,
		sp.ex, sp.ey, x2, y2, color,
	), sp.mx, sp.my
}

func drawDamper(x1, y1, x2, y2 float64, color string, customBody, customPos float64) (string, float64, float64) {
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, 24.0, 14.0, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	halfW := 16.0
	cylH := sp.bodyLen
	piston := fmt.Sprintf(
		`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>`,
		x1, y1, sp.mx, sp.my, color,
		sp.mx-sp.px*10, sp.my-sp.py*10, sp.mx+sp.px*10, sp.my+sp.py*10, color,
	)
	cTopX, cTopY := sp.mx-sp.ux*cylH*0.375, sp.my-sp.uy*cylH*0.375
	cBotX, cBotY := sp.mx+sp.ux*cylH*0.625, sp.my+sp.uy*cylH*0.625
	cup := fmt.Sprintf(
		`<polyline points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="2"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`,
		cTopX-sp.px*halfW, cTopY-sp.py*halfW,
		cBotX-sp.px*halfW, cBotY-sp.py*halfW,
		cBotX+sp.px*halfW, cBotY+sp.py*halfW,
		cTopX+sp.px*halfW, cTopY+sp.py*halfW,
		color,
		cBotX, cBotY, x2, y2, color,
	)
	return piston + cup, sp.mx, sp.my
}

func drawResistorBox(x1, y1, x2, y2 float64, boxBg, color string, customBody, customPos float64) (string, float64, float64) {
	L0 := math.Hypot(x2-x1, y2-y1)
	defBody := math.Min(54.0, math.Max(26.0, L0*0.44))
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, defBody, 16.0, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	ppx, ppy := sp.px*8.5, sp.py*8.5
	return fmt.Sprintf(
		`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`+
			`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="2" stroke-linejoin="miter"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`,
		x1, y1, sp.sx, sp.sy, color,
		sp.sx-ppx, sp.sy-ppy, sp.ex-ppx, sp.ey-ppy, sp.ex+ppx, sp.ey+ppy, sp.sx+ppx, sp.sy+ppy, boxBg, color,
		sp.ex, sp.ey, x2, y2, color,
	), sp.mx, sp.my
}

func drawDiode(x1, y1, x2, y2 float64, boxBg, color string, customBody, customPos float64) (string, float64, float64) {
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, 18.0, 12.0, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	ppx, ppy := sp.px*10, sp.py*10
	return fmt.Sprintf(
		`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`+
			`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`,
		x1, y1, sp.sx, sp.sy, color,
		sp.sx-ppx, sp.sy-ppy, sp.sx+ppx, sp.sy+ppy, sp.ex, sp.ey, boxBg, color,
		sp.ex-ppx, sp.ey-ppy, sp.ex+ppx, sp.ey+ppy, color,
		sp.ex, sp.ey, x2, y2, color,
	), sp.mx, sp.my
}

func drawSwitch(x1, y1, x2, y2 float64, bg, color string, closed bool, customBody, customPos float64) (string, float64, float64) {
	L0 := math.Hypot(x2-x1, y2-y1)
	if L0 < 12 {
		return "", (x1 + x2) / 2, (y1 + y2) / 2
	}
	sp, ok := computeLeadedSpanGo(x1, y1, x2, y2, math.Min(34.0, L0*0.42), 14.0, customBody, customPos)
	if !ok {
		return "", sp.mx, sp.my
	}
	gap := sp.bodyLen
	bx, by := sp.ex, sp.ey
	if !closed {
		bx = sp.sx + sp.ux*(gap*0.92) - sp.px*(gap*0.45)
		by = sp.sy + sp.uy*(gap*0.92) - sp.py*(gap*0.45)
	}
	return fmt.Sprintf(
		`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`+
			`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>`+
			`<circle cx="%.1f" cy="%.1f" r="3" fill="%s" stroke="%s" stroke-width="1.6"/>`+
			`<circle cx="%.1f" cy="%.1f" r="3" fill="%s" stroke="%s" stroke-width="1.6"/>`,
		x1, y1, sp.sx, sp.sy, color,
		sp.ex, sp.ey, x2, y2, color,
		sp.sx, sp.sy, bx, by, color,
		sp.sx, sp.sy, bg, color,
		sp.ex, sp.ey, bg, color,
	), sp.mx, sp.my
}
