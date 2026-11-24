package tools

import (
	"fmt"
	"html"
	"math"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

type chemItem struct {
	id        string
	lineIndex int
	kind      string
	x1, y1    float64
	x2, y2    float64
	hasEnd    bool
	w, h      float64
	points    [][2]float64
	label     string
	flags     []string
}

var chemDefaultSizes = map[string][2]float64{
	"beaker":      {64, 78},
	"flask":       {68, 86},
	"round_flask": {66, 86},
	"grad_cyl":    {34, 108},
	"test_tube":   {24, 92},
	"burette":     {26, 134},
	"funnel":      {58, 84},
	"gas_jar":     {56, 88},
	"water_bath":  {160, 74},
	"petri":       {74, 22},
	"crucible":    {46, 36},
	"burner":      {52, 62},
	"tripod":      {84, 68},
	"stand":       {92, 210},
	"thermometer": {20, 104},
	"balance":     {110, 62},
	"valve":       {24, 24},
	"bubble":      {26, 36},
	"drop":        {14, 22},
	"chem_eq":     {160, 28},
}

var chemColorSwatches = map[string][2]string{
	"blue":   {"rgba(56, 189, 248, 0.45)", "#0284c7"},
	"clear":  {"rgba(186, 230, 253, 0.28)", "#60a5fa"},
	"purple": {"rgba(168, 85, 247, 0.48)", "#9333ea"},
	"pink":   {"rgba(244, 114, 182, 0.45)", "#db2777"},
	"amber":  {"rgba(245, 158, 11, 0.46)", "#d97706"},
	"green":  {"rgba(52, 211, 153, 0.44)", "#059669"},
	"red":    {"rgba(248, 113, 113, 0.46)", "#dc2626"},
	"yellow": {"rgba(250, 204, 21, 0.42)", "#ca8a04"},
}

var (
	reChemHead      = regexp.MustCompile(`^([a-zA-Z_]+)\s+(.+)$`)
	reChemPair      = regexp.MustCompile(`^\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)(.*)$`)
	reChemMultiPair = regexp.MustCompile(`\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)`)
	reChemColorHex  = regexp.MustCompile(`^#[0-9a-fA-F]{3,8}$`)
)

func chemParseSinglePair(s string) (float64, float64, bool) {
	m := reChemPair.FindStringSubmatch(strings.TrimSpace(s))
	if m == nil {
		return 0, 0, false
	}
	x, err1 := strconv.ParseFloat(m[1], 64)
	y, err2 := strconv.ParseFloat(m[2], 64)
	return x, y, err1 == nil && err2 == nil
}

func resolveChemLiquidColorGo(flags []string, fallbackStroke string) (string, string) {
	for _, f := range flags {
		t := strings.TrimSpace(f)
		low := strings.ToLower(t)
		if strings.HasPrefix(low, "color=") {
			val := strings.TrimSpace(t[6:])
			if pair, ok := chemColorSwatches[strings.ToLower(val)]; ok {
				return pair[0], pair[1]
			}
			if reChemColorHex.MatchString(val) || strings.HasPrefix(strings.ToLower(val), "rgb") {
				return val, fallbackStroke
			}
		}
	}
	return "rgba(56, 189, 248, 0.34)", "#0284c7"
}

func chemNumFlag(flags []string, prefix string, fallback float64) float64 {
	key := strings.ToLower(prefix) + "="
	for _, f := range flags {
		low := strings.ToLower(strings.TrimSpace(f))
		if strings.HasPrefix(low, key) {
			if v, err := strconv.ParseFloat(strings.TrimSpace(low[len(key):]), 64); err == nil && !math.IsNaN(v) {
				return v
			}
		}
	}
	return fallback
}

func chemHasFlag(flags []string, name string) bool {
	low := strings.ToLower(name)
	for _, f := range flags {
		t := strings.ToLower(strings.TrimSpace(f))
		if t == low || strings.HasPrefix(t, low+"=") {
			return true
		}
	}
	return false
}

func formatChemSVGGo(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	hasChemArrows := strings.Contains(s, `\ce{`) || strings.Contains(s, `\xrightarrow`) || strings.Contains(s, `\xlongequal`) || strings.Contains(s, `\rightleftharpoons`) || strings.Contains(s, `<=>`) || strings.Contains(s, `->`)
	if !hasChemArrows && (strings.Contains(s, "**") || strings.Contains(s, "`") || strings.Contains(s, `\frac`) || strings.Contains(s, `\sqrt`)) {
		return formatMathSVG(s)
	}
	reDol := regexp.MustCompile(`\$([^$\n]+)\$|\\\((.+?)\\\)`)
	s = reDol.ReplaceAllString(s, "$1$2")
	reText := regexp.MustCompile(`\\(?:text|mathrm)\{([^{}]+)\}`)
	s = reText.ReplaceAllString(s, "$1")
	s = regexp.MustCompile(`\*\*([^*\n]+)\*\*`).ReplaceAllString(s, "$1")
	reCe := regexp.MustCompile(`\\ce\{([^{}]+)\}`)
	s = reCe.ReplaceAllString(s, "$1")
	reXeq := regexp.MustCompile(`\\xlongequal\{\\Delta\}|==\s*\[?(?:\\Delta|Δ|加热)\]?\s*==`)
	s = reXeq.ReplaceAllString(s, " =^(Δ) ")
	reXra := regexp.MustCompile(`\\xrightarrow\{([^{}]+)\}`)
	s = reXra.ReplaceAllString(s, " →^($1) ")
	replacer := strings.NewReplacer(
		`\uparrow`, "↑",
		`\downarrow`, "↓",
		`\rightleftharpoons`, "⇌",
		"<=>", "⇌",
		`\rightarrow`, "→",
		`\to`, "→",
		"->", "→",
		`\Delta`, "Δ",
		`\alpha`, "α",
		`\beta`, "β",
		`\gamma`, "γ",
		`\omega`, "ω",
		`\cdot`, "·",
		`\times`, "×",
		`\,`, " ",
		`\;`, " ",
		`\ `, " ",
	)
	s = replacer.Replace(s)

	runes := []rune(s)
	var out strings.Builder
	for i := 0; i < len(runes); {
		ch := runes[i]
		if ch == ' ' {
			out.WriteRune(' ')
			i++
			continue
		}
		if (ch == '=' || ch == '→') && i+2 < len(runes) && runes[i+1] == '^' && runes[i+2] == '(' {
			end := -1
			for j := i + 3; j < len(runes); j++ {
				if runes[j] == ')' {
					end = j
					break
				}
			}
			if end > i+3 {
				cond := html.EscapeString(string(runes[i+3 : end]))
				sym := "⟶"
				if ch == '=' {
					sym = "══"
				}
				out.WriteString(fmt.Sprintf(`<tspan baseline-shift="super" font-size="0.65em">%s</tspan>%s`, cond, sym))
				i = end + 1
				continue
			}
		}
		if (ch == '^' || ch == '_') && i+1 < len(runes) {
			shift, fs := "super", "0.7em"
			if ch == '_' {
				shift, fs = "sub", "0.72em"
			}
			if runes[i+1] == '{' {
				end := -1
				for j := i + 2; j < len(runes); j++ {
					if runes[j] == '}' {
						end = j
						break
					}
				}
				if end > i+2 {
					out.WriteString(fmt.Sprintf(`<tspan baseline-shift="%s" font-size="%s">%s</tspan>`, shift, fs, html.EscapeString(string(runes[i+2:end]))))
					i = end + 1
					continue
				}
			}
			end := i + 1
			for end < len(runes) {
				r := runes[end]
				if (r >= '0' && r <= '9') || (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || r == '+' || r == '-' {
					end++
				} else {
					break
				}
			}
			if end > i+1 {
				out.WriteString(fmt.Sprintf(`<tspan baseline-shift="%s" font-size="%s">%s</tspan>`, shift, fs, html.EscapeString(string(runes[i+1:end]))))
				i = end
				continue
			}
		}
		if ch >= '0' && ch <= '9' && i > 0 {
			prev := runes[i-1]
			if (prev >= 'a' && prev <= 'z') || (prev >= 'A' && prev <= 'Z') || prev == ')' {
				end := i
				for end < len(runes) && runes[end] >= '0' && runes[end] <= '9' {
					end++
				}
				out.WriteString(fmt.Sprintf(`<tspan baseline-shift="sub" font-size="0.72em">%s</tspan>`, string(runes[i:end])))
				i = end
				continue
			}
		}
		out.WriteString(html.EscapeString(string(ch)))
		i++
	}
	return out.String()
}

func renderChemistrySVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	title, caption := "", ""
	var items []chemItem

	lines := strings.Split(strings.ReplaceAll(code, "\r", ""), "\n")
	for idx, raw := range lines {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") || strings.HasPrefix(trimmed, "//") {
			continue
		}
		low := strings.ToLower(trimmed)
		if strings.HasPrefix(low, "title:") {
			title = strings.TrimSpace(trimmed[6:])
			continue
		}
		if strings.HasPrefix(low, "caption:") {
			caption = strings.TrimSpace(trimmed[8:])
			continue
		}

		body := trimmed
		var flags []string
		if pIdx := strings.Index(body, "|"); pIdx >= 0 {
			for _, f := range strings.FieldsFunc(body[pIdx+1:], func(r rune) bool { return r == '|' || r == ',' || r == ';' }) {
				if tf := strings.TrimSpace(f); tf != "" {
					flags = append(flags, tf)
				}
			}
			body = strings.TrimSpace(body[:pIdx])
		}
		label := ""
		if cIdx := strings.Index(body, ":"); cIdx >= 0 {
			label = strings.TrimSpace(body[cIdx+1:])
			body = strings.TrimSpace(body[:cIdx])
		}

		hm := reChemHead.FindStringSubmatch(body)
		if hm == nil {
			continue
		}
		kind := strings.ToLower(hm[1])
		if kind == "label" {
			kind = "chem_eq"
		}
		if _, known := chemDefaultSizes[kind]; !known && kind != "condenser" && kind != "clamp" && kind != "tube" && kind != "gas_arrow" {
			continue
		}
		rest := strings.TrimSpace(hm[2])

		if kind == "tube" {
			matches := reChemMultiPair.FindAllStringSubmatch(rest, -1)
			var pts [][2]float64
			for _, m := range matches {
				px, err1 := strconv.ParseFloat(m[1], 64)
				py, err2 := strconv.ParseFloat(m[2], 64)
				if err1 == nil && err2 == nil {
					pts = append(pts, [2]float64{px, py})
				}
			}
			if len(pts) >= 2 {
				items = append(items, chemItem{
					id: fmt.Sprintf("ch_%d", idx), lineIndex: idx, kind: kind,
					x1: pts[0][0], y1: pts[0][1], x2: pts[len(pts)-1][0], y2: pts[len(pts)-1][1],
					hasEnd: true, points: pts, label: label, flags: flags,
				})
			}
			continue
		}

		if strings.Contains(rest, "->") {
			parts := strings.SplitN(rest, "->", 2)
			x1, y1, ok1 := chemParseSinglePair(parts[0])
			x2, y2, ok2 := chemParseSinglePair(parts[1])
			if ok1 && ok2 {
				items = append(items, chemItem{
					id: fmt.Sprintf("ch_%d", idx), lineIndex: idx, kind: kind,
					x1: x1, y1: y1, x2: x2, y2: y2, hasEnd: true, label: label, flags: flags,
				})
			}
			continue
		}

		pm := reChemPair.FindStringSubmatch(rest)
		if pm == nil {
			continue
		}
		x1, _ := strconv.ParseFloat(pm[1], 64)
		y1, _ := strconv.ParseFloat(pm[2], 64)
		def := chemDefaultSizes[kind]
		w, h := def[0], def[1]
		fields := strings.Fields(pm[3])
		if len(fields) >= 1 {
			if v, err := strconv.ParseFloat(fields[0], 64); err == nil && v > 0 {
				w = v
			}
		}
		if len(fields) >= 2 {
			if v, err := strconv.ParseFloat(fields[1], 64); err == nil && v > 0 {
				h = v
			}
		}
		items = append(items, chemItem{
			id: fmt.Sprintf("ch_%d", idx), lineIndex: idx, kind: kind,
			x1: x1, y1: y1, w: w, h: h, label: label, flags: flags,
		})
	}

	if len(items) == 0 {
		return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 120" width="380" height="120"><rect width="380" height="120" fill="%s" rx="8"/><text x="190" y="65" text-anchor="middle" fill="%s" font-size="13">暂无有效化学装置指令</text></svg>`, pal.bg, pal.muted), nil
	}

	minX, minY, maxX, maxY := 1e9, 1e9, -1e9, -1e9
	expand := func(x, y, px, py float64) {
		if x-px < minX {
			minX = x - px
		}
		if x+px > maxX {
			maxX = x + px
		}
		if y-py < minY {
			minY = y - py
		}
		if y+py > maxY {
			maxY = y + py
		}
	}
	for _, it := range items {
		if len(it.points) > 0 {
			for _, pt := range it.points {
				expand(pt[0], pt[1], 20, 20)
			}
		} else if it.hasEnd {
			expand(it.x1, it.y1, 26, 26)
			expand(it.x2, it.y2, 26, 26)
		} else {
			expand(it.x1, it.y1, it.w/2+24, it.h/2+24)
		}
	}
	if maxX-minX < 280 {
		pad := (280 - (maxX - minX)) / 2
		minX -= pad
		maxX += pad
	}
	if maxY-minY < 160 {
		pad := (160 - (maxY - minY)) / 2
		minY -= pad
		maxY += pad
	}
	if title != "" {
		minY -= 26
	}
	if caption != "" {
		maxY += 26
	}
	vw, vh := maxX-minX, maxY-minY

	orderWeight := func(k string) int {
		switch k {
		case "stand", "tripod", "water_bath":
			return 0
		case "burner", "balance":
			return 1
		case "tube", "clamp", "thermometer", "valve", "bubble", "drop", "gas_arrow":
			return 3
		case "chem_eq":
			return 4
		default:
			return 2
		}
	}
	sort.SliceStable(items, func(i, j int) bool {
		return orderWeight(items[i].kind) < orderWeight(items[j].kind)
	})

	var svg strings.Builder
	svg.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="%.0f %.0f %.0f %.0f" width="%.0f" height="%.0f" font-family="Times New Roman, Noto Serif SC, serif">`, minX, minY, vw, vh, vw, vh))
	svg.WriteString(fmt.Sprintf(`<rect x="%.0f" y="%.0f" width="%.0f" height="%.0f" fill="%s" rx="8"/>`, minX, minY, vw, vh, pal.bg))
	if title != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, (minX+maxX)/2, minY+22, pal.ink, formatMathSVG(title)))
	}
	for _, it := range items {
		svg.WriteString(drawChemItemGo(it, pal))
	}
	if caption != "" {
		svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, (minX+maxX)/2, maxY-10, pal.muted, formatMathSVG(caption)))
	}
	svg.WriteString(`</svg>`)
	return svg.String(), nil
}

func drawSolidGranulesGo(cx, yBot, span float64, ink string) string {
	n := int(math.Floor(span / 8))
	if n < 4 {
		n = 4
	}
	var out strings.Builder
	for i := 0; i < n; i++ {
		denom := float64(n - 1)
		if denom < 1 {
			denom = 1
		}
		ox := cx - span*0.36 + (span*0.72*float64(i))/denom
		oy := yBot - 3.5 - float64(i%2)*3.2
		out.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="2.1" fill="%s" opacity="0.65"/>`, ox, oy, ink))
	}
	return out.String()
}

func drawLiquidBubblesGo(cx, yTop, yBot, span float64, stroke string) string {
	h := math.Max(10, yBot-yTop)
	var out strings.Builder
	for i := 0; i < 4; i++ {
		sign := 1.0
		if i%2 == 0 {
			sign = -1.0
		}
		bx := cx + (sign*span*0.16*float64(i+1))/4.0
		by := yBot - h*(0.22+float64(i)*0.19)
		r := 1.8 + float64(i%2)*0.8
		out.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="1"/>`, bx, by, r, stroke))
	}
	return out.String()
}

func drawChemItemGo(it chemItem, pal engPalette) string {
	dark := pal.bg == "#0b1e29"
	glassFill := "rgba(224, 242, 254, 0.36)"
	if dark {
		glassFill = "rgba(56, 189, 248, 0.09)"
	}
	liqFill, liqStroke := resolveChemLiquidColorGo(it.flags, pal.ink)
	liqPct := math.Max(0, math.Min(92, chemNumFlag(it.flags, "liquid", 0)))
	tiltDeg := math.Max(-80, math.Min(80, chemNumFlag(it.flags, "tilt", 0)))
	boil := chemHasFlag(it.flags, "boil")
	solid := chemHasFlag(it.flags, "solid")
	stir := chemHasFlag(it.flags, "stir")
	stopper := chemHasFlag(it.flags, "stopper")
	lid := chemHasFlag(it.flags, "lid")
	invert := chemHasFlag(it.flags, "invert")
	stroke := pal.ink
	x1, y1, x2, y2, w, h := it.x1, it.y1, it.x2, it.y2, it.w, it.h
	lbl := formatChemSVGGo(it.label)
	if lbl == "" && it.label != "" {
		lbl = formatMathSVG(it.label)
	}

	wrap := func(inner string) string {
		if invert {
			return fmt.Sprintf(`<g transform="rotate(180 %.1f %.1f)">%s</g>`, x1, y1, inner)
		}
		if tiltDeg != 0 {
			return fmt.Sprintf(`<g transform="rotate(%.1f %.1f %.1f)">%s</g>`, tiltDeg, x1, y1, inner)
		}
		return inner
	}

	var out strings.Builder
	switch it.kind {
	case "beaker":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		var inner strings.Builder
		pathD := fmt.Sprintf("M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f L %.1f,%.1f",
			lx-4, ty, lx, ty+6, lx, by-6, lx, by, lx+6, by, rx-6, by, rx, by, rx, by-6, rx, ty+5, rx+6, ty)
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`, pathD, glassFill, stroke))
		if liqPct > 0 {
			lh := ((h - 10) * liqPct) / 100
			ly := by - lh
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="%s"/>`,
				lx+1.5, ly, rx-1.5, ly, rx-1.5, by-6, rx-1.5, by-1.5, rx-6, by-1.5, lx+6, by-1.5, lx+1.5, by-1.5, lx+1.5, by-6, liqFill))
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>`, lx+1.5, ly, rx-1.5, ly, liqStroke))
			if boil {
				inner.WriteString(drawLiquidBubblesGo(x1, ly, by-4, w, stroke))
			}
		}
		if solid {
			inner.WriteString(drawSolidGranulesGo(x1, by-2, w-8, stroke))
		}
		if stir {
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5" stroke-linecap="round"/>`, x1+w*0.22, ty-14, x1-w*0.16, by-5, stroke))
		}
		for t := 1; t <= 4; t++ {
			gy := by - (h*0.72*float64(t))/4.0
			tw := 5.0
			if t%2 == 0 {
				tw = 8.0
			}
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>`, lx+3, gy, lx+3+tw, gy, pal.muted))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "flask":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		nw := w * 0.34
		nLx, nRx := x1-nw/2, x1+nw/2
		neckY := ty + h*0.28
		var inner strings.Builder
		bodyD := fmt.Sprintf("M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f",
			nLx-3, ty, nLx, ty+4, nLx, neckY, lx+2, by-7, lx, by, lx+8, by, rx-8, by, rx, by, rx-2, by-7, nRx, neckY, nRx, ty+4, nRx+3, ty)
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`, bodyD, glassFill, stroke))
		if liqPct > 0 {
			usableH := by - neckY
			lh := math.Min(usableH-4, ((h-14)*liqPct)/100)
			ly := by - lh
			frac := math.Min(1, lh/math.Max(1, usableH))
			halfSpan := nw/2 + ((w-nw)/2)*(1-frac) - 2
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="%s"/>`,
				x1-halfSpan, ly, x1+halfSpan, ly, rx-3, by-6, rx-1, by-1.5, rx-8, by-1.5, lx+8, by-1.5, lx+1, by-1.5, lx+3, by-6, liqFill))
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>`, x1-halfSpan, ly, x1+halfSpan, ly, liqStroke))
			if boil {
				inner.WriteString(drawLiquidBubblesGo(x1, ly, by-4, halfSpan*1.6, stroke))
			}
		}
		if solid {
			inner.WriteString(drawSolidGranulesGo(x1, by-2, w*0.72, stroke))
		}
		if stopper {
			inner.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.4"/>`, nLx+1, ty-6, nRx-1, ty-6, nRx-2, ty+6, nLx+2, ty+6, pal.boxBg, stroke))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "round_flask":
		r := math.Min(w, h*0.65) * 0.48
		cy := y1 + h/2 - r
		ty := y1 - h/2
		nw := math.Max(14, r*0.44)
		nLx, nRx := x1-nw/2, x1+nw/2
		neckJoinY := cy - math.Sqrt(math.Max(0, r*r-(nw/2)*(nw/2)))
		var inner strings.Builder
		if liqPct > 0 {
			clipId := "rf_" + it.id
			ly := cy + r - (2*r*math.Min(92, liqPct))/100
			inner.WriteString(fmt.Sprintf(`<defs><clipPath id="%s"><circle cx="%.1f" cy="%.1f" r="%.1f"/></clipPath></defs>`, clipId, x1, cy, r-1.5))
			inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" clip-path="url(#%s)"/>`, x1-r, ly, 2*r, 2*r, liqFill, clipId))
			if math.Abs(ly-cy) < r-1 {
				hc := math.Sqrt(math.Max(0, r*r-(ly-cy)*(ly-cy))) - 1.5
				inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, x1-hc, ly, x1+hc, ly, liqStroke))
			}
			if boil {
				inner.WriteString(drawLiquidBubblesGo(x1, math.Max(ly, cy-r*0.6), cy+r-3, r*1.4, stroke))
			}
		}
		if solid {
			inner.WriteString(drawSolidGranulesGo(x1, cy+r-3, r*1.1, stroke))
		}
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f A %.1f,%.1f 0 1,0 %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
			nLx-3, ty, nLx, ty+4, nLx, neckJoinY, r, r, nRx, neckJoinY, nRx, ty+4, nRx+3, ty, glassFill, stroke))
		if chemHasFlag(it.flags, "sidearm") {
			sy := ty + (neckJoinY-ty)*0.45
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.6" stroke-linecap="round"/>`, nRx, sy, nRx+24, sy+9, stroke))
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4" stroke-linecap="round"/>`, nRx, sy, nRx+24, sy+9, pal.bg))
		}
		if stopper {
			inner.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.4"/>`, nLx+1, ty-6, nRx-1, ty-6, nRx-2, ty+6, nLx+2, ty+6, pal.boxBg, stroke))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, x1, cy+r+16, stroke, lbl))
		}

	case "grad_cyl":
		lx, rx, ty, by := x1-w*0.34, x1+w*0.34, y1-h/2, y1+h/2-6
		var inner strings.Builder
		inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>`, lx, ty, rx-lx, by-ty, glassFill))
		if liqPct > 0 {
			lh := ((by - ty - 6) * liqPct) / 100
			ly := by - lh
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Z" fill="%s"/>`, lx+1, ly-2, x1, ly+3, rx-1, ly-2, rx-1, by, lx+1, by, liqFill))
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.3"/>`, lx+1, ly-2, x1, ly+3, rx-1, ly-2, liqStroke))
		}
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.8" stroke-linecap="round"/>`, lx-4, ty, lx, ty+5, lx, by, rx, by, rx, ty+4, rx+4, ty, stroke))
		inner.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.7"/>`, x1-w*0.56, by+6, x1+w*0.56, by+6, rx+2, by, lx-2, by, pal.boxBg, stroke))
		for i := 1; i <= 9; i++ {
			gy := by - ((by-ty-10)*float64(i))/10.0
			tw := w * 0.2
			sw := 0.9
			if i%5 == 0 {
				tw = w * 0.34
				sw = 1.3
			}
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"/>`, rx, gy, rx-tw, gy, pal.muted, sw))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, x1, by+20, stroke, lbl))
		}

	case "test_tube":
		tw := math.Min(w, 34)
		r := tw / 2
		lx, rx, ty, by := x1-r, x1+r, y1-h/2, y1+h/2
		cs := by - r
		var inner strings.Builder
		if liqPct > 0 {
			lh := ((h - 8) * liqPct) / 100
			ly := by - lh
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f A %.1f,%.1f 0 0,1 %.1f,%.1f Z" fill="%s"/>`, lx+1.5, ly, rx-1.5, ly, rx-1.5, cs, r-1.5, r-1.5, lx+1.5, cs, liqFill))
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, lx+1.5, ly, rx-1.5, ly, liqStroke))
			if boil {
				inner.WriteString(drawLiquidBubblesGo(x1, ly, by-4, tw, stroke))
			}
		}
		if solid {
			inner.WriteString(drawSolidGranulesGo(x1, by-3, tw-4, stroke))
		}
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f A %.1f,%.1f 0 0,0 %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.8" stroke-linecap="round"/>`,
			lx-3, ty, lx, ty+4, lx, cs, r, r, rx, cs, rx, ty+4, rx+3, ty, glassFill, stroke))
		if stopper {
			inner.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.4"/>`, lx+1, ty-6, rx-1, ty-6, rx-2, ty+6, lx+2, ty+6, pal.boxBg, stroke))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "burette":
		bw := math.Min(w, 18)
		lx, rx, ty, tipY := x1-bw/2, x1+bw/2, y1-h/2, y1+h/2
		cockY := tipY - 26
		var inner strings.Builder
		if liqPct > 0 {
			lh := ((cockY - ty - 8) * liqPct) / 100
			ly := cockY - lh
			inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>`, lx+1, ly, bw-2, lh, liqFill))
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.2"/>`, lx+1, ly-1.5, x1, ly+2, rx-1, ly-1.5, liqStroke))
		}
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.6" stroke-linejoin="round"/>`,
			lx-3, ty, lx, ty+4, lx, cockY, x1-2.5, cockY+8, x1-1.2, tipY, x1+1.2, tipY, x1+2.5, cockY+8, rx, cockY, rx, ty+4, rx+3, ty, glassFill, stroke))
		inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="18" height="5" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>`, x1-9, cockY+2, pal.accent, stroke))
		if chemHasFlag(it.flags, "drop") {
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="%s"/>`, x1, tipY+6, x1+4, tipY+12, x1, tipY+15, x1-4, tipY+12, x1, tipY+6, liqStroke))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="13">%s</text>`, rx+10, y1, stroke, lbl))
		}

	case "funnel":
		isSep := chemHasFlag(it.flags, "sep")
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		stemTopY := y1 + h*0.08
		var inner strings.Builder
		if isSep {
			neckW := 14.0
			cockY := by - 20
			d := fmt.Sprintf("M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f C %.1f,%.1f %.1f,%.1f %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f C %.1f,%.1f %.1f,%.1f %.1f,%.1f Z",
				x1-neckW/2, ty, x1+neckW/2, ty, x1+neckW/2, ty+10, rx+2, ty+22, rx-4, stemTopY-8, x1+4, cockY, x1+2, by, x1-2, by, x1-4, cockY, lx+4, stemTopY-8, lx-2, ty+22, x1-neckW/2, ty+10)
			if liqPct > 0 {
				ly := cockY - ((cockY-(ty+16))*liqPct)/100
				inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f C %.1f,%.1f %.1f,%.1f %.1f,%.1f L %.1f,%.1f C %.1f,%.1f %.1f,%.1f %.1f,%.1f Z" fill="%s"/>`,
					lx+5, ly, rx-5, ly, rx-6, stemTopY-6, x1+4, cockY-2, x1+3, cockY, x1-3, cockY, x1-4, cockY-2, lx+6, stemTopY-6, lx+5, ly, liqFill))
			}
			inner.WriteString(fmt.Sprintf(`<path d="%s" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`, d, glassFill, stroke))
			inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="18" height="4.5" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>`, x1-9, cockY-2, pal.accent, stroke))
			inner.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.3"/>`, x1-6, ty-6, x1+6, ty-6, x1+5, ty+5, x1-5, ty+5, pal.boxBg, stroke))
		} else {
			d := fmt.Sprintf("M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Z",
				lx, ty, rx, ty, x1+3, stemTopY, x1+3, by, x1-3, by-5, x1-3, stemTopY)
			inner.WriteString(fmt.Sprintf(`<path d="%s" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`, d, glassFill, stroke))
			inner.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.2" stroke-dasharray="3,2"/>`, lx+6, ty-2, x1, stemTopY-3, rx-6, ty-2, pal.muted))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="13">%s</text>`, rx+6, y1-4, stroke, lbl))
		}

	case "gas_jar":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		ni := w * 0.14
		var inner strings.Builder
		if chemHasFlag(it.flags, "gas") {
			inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="3" fill="%s" opacity="0.45"/>`, lx+3, ty+10, w-6, h-14, liqFill))
		}
		if liqPct > 0 {
			lh := ((h - 12) * liqPct) / 100
			inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>`, lx+1.5, by-lh, w-3, lh-1.5, liqFill))
		}
		jarD := fmt.Sprintf("M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Z",
			lx+ni-4, ty, rx-ni+4, ty, rx-ni, ty+6, rx, ty+12, rx, by-5, rx, by, rx-6, by, lx+6, by, lx, by, lx, by-5, lx, ty+12, lx+ni, ty+6)
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`, jarD, glassFill, stroke))
		if lid {
			inner.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="3.5" fill="%s" stroke="%s" stroke-width="1.2"/>`, lx+ni-8, ty-3.5, w-2*ni+16, pal.boxBg, stroke))
		}
		out.WriteString(wrap(inner.String()))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13" font-weight="bold">%s</text>`, x1, y1+6, stroke, lbl))
		}

	case "water_bath":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		pct := liqPct
		if pct <= 0 {
			pct = 72
		}
		lh := ((h - 6) * pct) / 100
		ly := by - lh
		out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>`, lx+2, ly, w-4, lh-2, liqFill))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5"/>`, lx+2, ly, rx-2, ly, liqStroke))
		out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="none" stroke="%s" stroke-width="2" stroke-linejoin="round"/>`, lx-4, ty, lx, ty, lx, by, rx, by, rx, ty, rx+4, ty, stroke))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "petri":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.7"/>`, lx, ty, lx, by, rx, by, rx, ty, glassFill, stroke))
		if solid {
			out.WriteString(drawSolidGranulesGo(x1, by-2, w*0.7, stroke))
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, x1, by+15, stroke, lbl))
		}

	case "crucible":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`, lx, ty, lx+w*0.16, by, rx-w*0.16, by, rx, ty, pal.boxBg, stroke))
		if lid {
			out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1.5"/>`, lx-4, ty-3, x1, ty-11, rx+4, ty-3, pal.boxBg, stroke))
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, x1, by+15, stroke, lbl))
		}

	case "condenser":
		dx, dy := x2-x1, y2-y1
		L := math.Hypot(dx, dy)
		if L >= 12 {
			ux, uy := dx/L, dy/L
			nx, ny := -uy, ux
			jr := 11.0
			jStart, jEnd := 12.0, math.Max(22.0, L-12)
			sx1, sy1 := x1+ux*jStart, y1+uy*jStart
			ex1, ey1 := x1+ux*jEnd, y1+uy*jEnd
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4.2" stroke-linecap="round"/>`, x1, y1, x2, y2, stroke))
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.1" stroke-linecap="round"/>`, x1, y1, x2, y2, pal.bg))
			out.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.6"/>`,
				sx1+nx*jr, sy1+ny*jr, ex1+nx*jr, ey1+ny*jr, ex1-nx*jr, ey1-ny*jr, sx1-nx*jr, sy1-ny*jr, glassFill, stroke))
			n1x, n1y := ex1-ux*8-nx*jr, ey1-uy*8-ny*jr
			n2x, n2y := sx1+ux*8+nx*jr, sy1+uy*8+ny*jr
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>`, n1x, n1y, n1x-nx*12, n1y-ny*12, stroke))
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>`, n2x, n2y, n2x+nx*12, n2y+ny*12, stroke))
			if lbl != "" {
				out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, (x1+x2)/2+nx*24, (y1+y2)/2+ny*24, stroke, lbl))
			}
		}

	case "burner":
		hasFlame := chemHasFlag(it.flags, "flame") || !chemHasFlag(it.flags, "noflame")
		isBunsen := chemHasFlag(it.flags, "bunsen")
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		bodyTop := by - h*0.45
		if isBunsen {
			out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="40" height="8" rx="3" fill="%s" stroke="%s" stroke-width="1.7"/>`, x1-20, by-8, pal.boxBg, stroke))
			out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="9" height="%.1f" fill="%s" stroke="%s" stroke-width="1.6"/>`, x1-4.5, ty+18, by-8-(ty+18), pal.boxBg, stroke))
			if hasFlame {
				fy := ty + 18
				out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="rgba(56, 189, 248, 0.72)" stroke="#0284c7" stroke-width="1"/>`, x1, fy-26, x1+9, fy-10, x1+4, fy, x1-4, fy, x1-9, fy-10, x1, fy-26))
			}
		} else {
			out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1.8" stroke-linejoin="round"/>`,
				x1-14, bodyTop, x1+14, bodyTop, rx, by-8, rx, by, rx-7, by, lx+7, by, lx, by, lx, by-8, glassFill, stroke))
			out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="rgba(186, 230, 253, 0.45)"/>`,
				lx+4, by-14, rx-4, by-14, rx-2, by-6, rx-2, by-2, rx-7, by-2, lx+7, by-2, lx+2, by-2, lx+2, by-6))
			out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="10" height="6" rx="1.5" fill="%s" stroke="%s" stroke-width="1.4"/>`, x1-5, bodyTop-6, pal.boxBg, stroke))
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>`, x1, bodyTop-6, x1, bodyTop-12, stroke))
			if hasFlame {
				fy := bodyTop - 11
				out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="rgba(251, 146, 60, 0.85)" stroke="#ea580c" stroke-width="1"/>`, x1, fy-23, x1+10, fy-9, x1+4, fy, x1-4, fy, x1-10, fy-9, x1, fy-23))
				out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="#fef08a"/>`, x1, fy-14, x1+4.5, fy-5, x1+2, fy, x1-2, fy, x1-4.5, fy-5, x1, fy-14))
			}
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "tripod":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2" stroke-linecap="round"/>`, lx+10, ty, rx-10, ty, stroke))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4" stroke-linecap="round"/>`, lx+14, ty, lx, by, stroke))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2" stroke-linecap="round"/>`, x1, ty, x1+3, by, pal.muted))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4" stroke-linecap="round"/>`, rx-14, ty, rx, by, stroke))
		if chemHasFlag(it.flags, "gauze") {
			out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="5" rx="1.5" fill="%s" stroke="%s" stroke-width="1.3"/>`, lx+6, ty-5, w-12, pal.boxBg, stroke))
			out.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="2" fill="%s"/>`, x1, ty-2.5, pal.muted))
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, x1, by+15, stroke, lbl))
		}

	case "stand":
		ty, by := y1-h/2, y1+h/2
		bw := math.Max(46, w)
		out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="8" rx="2" fill="%s" stroke="%s" stroke-width="2"/>`, x1-bw/2, by-8, bw, pal.boxBg, stroke))
		out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="5" height="%.1f" rx="1.5" fill="%s"/>`, x1-2.5, ty, by-8-ty, stroke))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "clamp":
		dx, dy := x2-x1, y2-y1
		L := math.Hypot(dx, dy)
		if L >= 6 {
			ux, uy := dx/L, dy/L
			nx, ny := -uy, ux
			out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="10" height="10" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>`, x1-5, y1-5, pal.accent, stroke))
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.6" stroke-linecap="round"/>`, x1, y1, x2, y2, stroke))
			j := 11.0
			out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round"/>`, x2+nx*j, y2+ny*j, x2+ux*8, y2+uy*8, x2-nx*j, y2-ny*j, stroke))
		}

	case "thermometer":
		ty, by := y1-h/2, y1+h/2
		bulbR := 5.5
		bulbCy := by - bulbR
		defPct := 60.0
		if liqPct > 0 {
			defPct = liqPct
		}
		pct := math.Max(10, math.Min(95, chemNumFlag(it.flags, "temp", defPct)))
		mercTop := bulbCy - ((bulbCy-(ty+6))*pct)/100
		out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="6" height="%.1f" rx="3" fill="%s" stroke="%s" stroke-width="1.4"/>`, x1-3, ty, bulbCy-ty, glassFill, stroke))
		out.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#ef4444" stroke="%s" stroke-width="1.4"/>`, x1, bulbCy, bulbR, stroke))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round"/>`, x1, bulbCy, x1, mercTop))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="12.5">%s</text>`, x1+10, ty+12, stroke, lbl))
		}

	case "balance":
		lx, rx, ty, by := x1-w/2, x1+w/2, y1-h/2, y1+h/2
		out.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="8" rx="2" fill="%s" stroke="%s" stroke-width="1.6"/>`, x1-w*0.34, by-8, w*0.68, pal.boxBg, stroke))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.6"/>`, x1, by-8, x1, ty+8, stroke))
		out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>`, lx+10, ty+8, rx-10, ty+8, stroke))
		for _, px := range []float64{lx + 10, rx - 10} {
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2"/>`, px, ty+8, px-10, ty+28, pal.muted))
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2"/>`, px, ty+8, px+10, ty+28, pal.muted))
			out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f L %.1f,%.1f L %.1f,%.1f L %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1.4"/>`, px-13, ty+28, px+13, ty+28, px+9, ty+33, px-9, ty+33, pal.boxBg, stroke))
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, x1, by+16, stroke, lbl))
		}

	case "tube":
		pts := it.points
		if len(pts) < 2 {
			pts = [][2]float64{{x1, y1}, {x2, y2}}
		}
		var pd strings.Builder
		pd.WriteString(fmt.Sprintf("M %.1f,%.1f", pts[0][0], pts[0][1]))
		for i := 1; i < len(pts)-1; i++ {
			px, py := pts[i-1][0], pts[i-1][1]
			cx, cy := pts[i][0], pts[i][1]
			nx, ny := pts[i+1][0], pts[i+1][1]
			d1 := math.Hypot(cx-px, cy-py)
			d2 := math.Hypot(nx-cx, ny-cy)
			if d1 < 2 || d2 < 2 {
				pd.WriteString(fmt.Sprintf(" L %.1f,%.1f", cx, cy))
				continue
			}
			rr := math.Min(8.0, math.Min(d1*0.42, d2*0.42))
			sx, sy := cx-((cx-px)/d1)*rr, cy-((cy-py)/d1)*rr
			ex, ey := cx+((nx-cx)/d2)*rr, cy+((ny-cy)/d2)*rr
			pd.WriteString(fmt.Sprintf(" L %.1f,%.1f Q %.1f,%.1f %.1f,%.1f", sx, sy, cx, cy, ex, ey))
		}
		last := pts[len(pts)-1]
		pd.WriteString(fmt.Sprintf(" L %.1f,%.1f", last[0], last[1]))
		dash := ""
		if chemHasFlag(it.flags, "dashed") {
			dash = ` stroke-dasharray="5,4"`
		}
		out.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="%s" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"%s/>`, pd.String(), stroke, dash))
		out.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="%s" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"%s/>`, pd.String(), pal.bg, dash))
		if lbl != "" {
			mid := pts[len(pts)/2]
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, mid[0], mid[1]-9, stroke, lbl))
		}

	case "valve":
		closed := chemHasFlag(it.flags, "closed")
		out.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="7" fill="%s" stroke="%s" stroke-width="1.7"/>`, x1, y1, pal.boxBg, stroke))
		if closed {
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.8" stroke-linecap="round"/>`, x1-10, y1, x1+10, y1, pal.accent))
		} else {
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.8" stroke-linecap="round"/>`, x1, y1-10, x1, y1+10, pal.accent))
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12">%s</text>`, x1, y1-14, stroke, lbl))
		}

	case "gas_arrow":
		dx, dy := x2-x1, y2-y1
		L := math.Hypot(dx, dy)
		if L >= 6 {
			ux, uy := dx/L, dy/L
			col := liqStroke
			if chemHasFlag(it.flags, "accent") {
				col = pal.accent
			}
			out.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8" stroke-dasharray="4,2"/>`, x1, y1, x2, y2, col))
			out.WriteString(svgArrowHead(x2, y2, ux, uy, col))
			if lbl != "" {
				out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5" font-weight="bold">%s</text>`, (x1+x2)/2-uy*12, (y1+y2)/2+ux*12, col, lbl))
			}
		}

	case "bubble":
		offs := [][3]float64{{0, 0, 2.3}, {-5, -9, 2.8}, {4, -17, 2.5}, {-2, -26, 3.1}}
		for _, o := range offs {
			out.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1.3"/>`, x1+o[0], y1+o[1], o[2], glassFill, liqStroke))
		}
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="12.5">%s</text>`, x1+10, y1-14, stroke, lbl))
		}

	case "drop":
		out.WriteString(fmt.Sprintf(`<path d="M %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Q %.1f,%.1f %.1f,%.1f Z" fill="%s"/>`, x1, y1-6, x1+5, y1+2, x1, y1+6, x1-5, y1+2, x1, y1-6, liqStroke))
		if lbl != "" {
			out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="start" fill="%s" font-size="12.5">%s</text>`, x1+10, y1+4, stroke, lbl))
		}

	case "chem_eq":
		txt := lbl
		if txt == "" {
			txt = formatChemSVGGo("H2O")
		}
		out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="14" font-weight="bold">%s</text>`, x1, y1, stroke, txt))
	}
	return out.String()
}
