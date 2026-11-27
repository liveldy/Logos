package tools

import (
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"strings"
	"unicode"
)

// Safe recursive-descent math evaluator for expressions like sin(sqrt(x**2 + y**2)), exp(-0.25*x)*cos(y).
type mathParser struct {
	s   string
	pos int
	x   float64
	y   float64
}

func evalMathExpr(expr string, x, y float64) float64 {
	expr = strings.ReplaceAll(expr, "**", "^")
	p := &mathParser{s: expr, x: x, y: y}
	v := p.parseExpr()
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return v
}

func (p *mathParser) skipWS() {
	for p.pos < len(p.s) && unicode.IsSpace(rune(p.s[p.pos])) {
		p.pos++
	}
}

func (p *mathParser) parseExpr() float64 {
	v := p.parseTerm()
	for {
		p.skipWS()
		if p.pos >= len(p.s) {
			break
		}
		ch := p.s[p.pos]
		if ch == '+' {
			p.pos++
			v += p.parseTerm()
		} else if ch == '-' {
			p.pos++
			v -= p.parseTerm()
		} else {
			break
		}
	}
	return v
}

func (p *mathParser) parseTerm() float64 {
	v := p.parsePower()
	for {
		p.skipWS()
		if p.pos >= len(p.s) {
			break
		}
		ch := p.s[p.pos]
		if ch == '*' {
			p.pos++
			v *= p.parsePower()
		} else if ch == '/' {
			p.pos++
			den := p.parsePower()
			if math.Abs(den) < 1e-12 {
				v = 0
			} else {
				v /= den
			}
		} else {
			break
		}
	}
	return v
}

func (p *mathParser) parsePower() float64 {
	base := p.parseUnary()
	p.skipWS()
	if p.pos < len(p.s) && p.s[p.pos] == '^' {
		p.pos++
		exp := p.parsePower()
		return math.Pow(base, exp)
	}
	return base
}

func (p *mathParser) parseUnary() float64 {
	p.skipWS()
	if p.pos < len(p.s) {
		if p.s[p.pos] == '-' {
			p.pos++
			return -p.parseUnary()
		}
		if p.s[p.pos] == '+' {
			p.pos++
			return p.parseUnary()
		}
	}
	return p.parsePrimary()
}

func (p *mathParser) parsePrimary() float64 {
	p.skipWS()
	if p.pos >= len(p.s) {
		return 0
	}
	if p.s[p.pos] == '(' {
		p.pos++
		v := p.parseExpr()
		p.skipWS()
		if p.pos < len(p.s) && p.s[p.pos] == ')' {
			p.pos++
		}
		return v
	}
	if unicode.IsDigit(rune(p.s[p.pos])) || p.s[p.pos] == '.' {
		start := p.pos
		for p.pos < len(p.s) && (unicode.IsDigit(rune(p.s[p.pos])) || p.s[p.pos] == '.') {
			p.pos++
		}
		v, _ := strconv.ParseFloat(p.s[start:p.pos], 64)
		return v
	}
	if unicode.IsLetter(rune(p.s[p.pos])) || p.s[p.pos] == '_' {
		start := p.pos
		for p.pos < len(p.s) && (unicode.IsLetter(rune(p.s[p.pos])) || unicode.IsDigit(rune(p.s[p.pos])) || p.s[p.pos] == '_') {
			p.pos++
		}
		ident := strings.ToLower(p.s[start:p.pos])
		p.skipWS()
		if p.pos < len(p.s) && p.s[p.pos] == '(' {
			p.pos++
			arg := p.parseExpr()
			var arg2 float64
			p.skipWS()
			if p.pos < len(p.s) && p.s[p.pos] == ',' {
				p.pos++
				arg2 = p.parseExpr()
			}
			p.skipWS()
			if p.pos < len(p.s) && p.s[p.pos] == ')' {
				p.pos++
			}
			switch ident {
			case "sin":
				return math.Sin(arg)
			case "cos":
				return math.Cos(arg)
			case "tan":
				return math.Tan(arg)
			case "exp":
				return math.Exp(arg)
			case "sqrt":
				if arg < 0 {
					return 0
				}
				return math.Sqrt(arg)
			case "abs":
				return math.Abs(arg)
			case "log", "ln":
				if arg <= 0 {
					return 0
				}
				return math.Log(arg)
			case "pow":
				return math.Pow(arg, arg2)
			case "atan":
				return math.Atan(arg)
			}
			return arg
		}
		switch ident {
		case "x":
			return p.x
		case "y":
			return p.y
		case "pi":
			return math.Pi
		case "e":
			return math.E
		}
	}
	return 0
}

// parseCoordPair parses "(x, y)" or "x,y".
func parseCoordPair(s string) (float64, float64, bool) {
	s = strings.TrimSpace(s)
	s = strings.TrimPrefix(s, "(")
	s = strings.TrimSuffix(s, ")")
	parts := strings.Split(s, ",")
	if len(parts) != 2 {
		return 0, 0, false
	}
	x, e1 := strconv.ParseFloat(strings.TrimSpace(parts[0]), 64)
	y, e2 := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64)
	return x, y, e1 == nil && e2 == nil
}

// renderGeometrySVG renders crisp Euclidean geometry, coordinates, vectors, circles, triangles, and angles.
func renderGeometrySVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var title, caption string
	var elems []string
	points := map[string][2]float64{}

	minX, maxX := 1e9, -1e9
	minY, maxY := 1e9, -1e9
	expand := func(x, y float64) {
		if x-40 < minX {
			minX = x - 40
		}
		if x+40 > maxX {
			maxX = x + 40
		}
		if y-40 < minY {
			minY = y - 40
		}
		if y+40 > maxY {
			maxY = y + 40
		}
	}

	resolveCoord := func(tok string) (float64, float64, bool) {
		tok = strings.TrimSpace(tok)
		if pt, ok := points[tok]; ok {
			return pt[0], pt[1], true
		}
		return parseCoordPair(tok)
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

		label := ""
		dashed := false
		if idx := strings.Index(line, "|"); idx >= 0 {
			opt := strings.ToLower(strings.TrimSpace(line[idx+1:]))
			if strings.Contains(opt, "dash") {
				dashed = true
			}
			line = strings.TrimSpace(line[:idx])
		}
		if idx := strings.Index(line, ":"); idx >= 0 {
			label = strings.TrimSpace(line[idx+1:])
			line = strings.TrimSpace(line[:idx])
		}

		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		cmd := strings.ToLower(fields[0])
		rest := strings.TrimSpace(line[len(fields[0]):])

		switch cmd {
		case "axes", "grid":
			// grid w h
			gw, gh := 360.0, 260.0
			if len(fields) >= 3 {
				if v, e := strconv.ParseFloat(fields[1], 64); e == nil {
					gw = v
				}
				if v, e := strconv.ParseFloat(fields[2], 64); e == nil {
					gh = v
				}
			}
			expand(0, 0)
			expand(gw, gh)
			for x := 0.0; x <= gw; x += 40 {
				elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="0" x2="%.1f" y2="%.1f" stroke="%s" stroke-opacity="0.2" stroke-width="1"/>`, x, x, gh, pal.muted))
			}
			for y := 0.0; y <= gh; y += 40 {
				elems = append(elems, fmt.Sprintf(`<line x1="0" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-opacity="0.2" stroke-width="1"/>`, y, gw, y, pal.muted))
			}
		case "point":
			// point A (x,y) : A(0,0)
			name := ""
			openP := strings.Index(rest, "(")
			closeP := strings.Index(rest, ")")
			if openP > 0 && closeP > openP {
				name = strings.TrimSpace(rest[:openP])
				if x, y, ok := parseCoordPair(rest[openP : closeP+1]); ok {
					if name != "" {
						points[name] = [2]float64{x, y}
					}
					expand(x, y)
					elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="4" fill="%s"/>`, x, y, pal.accent))
					lbl := label
					if lbl == "" {
						lbl = name
					}
					if lbl != "" {
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="14" font-style="italic">%s</text>`, x+8, y-8, pal.ink, formatMathSVG(lbl)))
					}
				}
			}
		case "segment", "line", "vector":
			parts := strings.Split(rest, "->")
			if len(parts) != 2 {
				parts = strings.Split(rest, "--")
			}
			if len(parts) == 2 {
				x1, y1, ok1 := resolveCoord(parts[0])
				x2, y2, ok2 := resolveCoord(parts[1])
				if ok1 && ok2 {
					expand(x1, y1)
					expand(x2, y2)
					dashAttr := ""
					if dashed {
						dashAttr = ` stroke-dasharray="6,4"`
					}
					strokeCol := pal.ink
					if cmd == "vector" {
						strokeCol = pal.accent
					}
					elems = append(elems, fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"%s/>`, x1, y1, x2, y2, strokeCol, dashAttr))
					if cmd == "vector" {
						dx, dy := x2-x1, y2-y1
						dist := math.Hypot(dx, dy)
						if dist > 0 {
							elems = append(elems, svgArrowHead(x2, y2, dx/dist, dy/dist, strokeCol))
						}
					}
					if label != "" {
						mx, my := (x1+x2)/2, (y1+y2)/2
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13.5" font-style="italic">%s</text>`, mx, my-10, pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "triangle", "polygon":
			toks := strings.Fields(rest)
			var pts [][2]float64
			for _, tk := range toks {
				if x, y, ok := resolveCoord(tk); ok {
					pts = append(pts, [2]float64{x, y})
					expand(x, y)
				}
			}
			if len(pts) >= 3 {
				var ps []string
				for _, pt := range pts {
					ps = append(ps, fmt.Sprintf("%.1f,%.1f", pt[0], pt[1]))
				}
				elems = append(elems, fmt.Sprintf(`<polygon points="%s" fill="%s" fill-opacity="0.18" stroke="%s" stroke-width="2"/>`, strings.Join(ps, " "), pal.accent, pal.ink))
			}
		case "circle":
			// circle (cx,cy) r : label
			openP := strings.Index(rest, "(")
			closeP := strings.Index(rest, ")")
			if openP >= 0 && closeP > openP {
				if cx, cy, ok := parseCoordPair(rest[openP : closeP+1]); ok {
					r, _ := strconv.ParseFloat(strings.TrimSpace(rest[closeP+1:]), 64)
					if r <= 0 {
						r = 50
					}
					expand(cx-r, cy-r)
					expand(cx+r, cy+r)
					elems = append(elems, fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="2"/>`, cx, cy, r, pal.ink))
					if label != "" {
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, cx, cy-r-8, pal.ink, formatMathSVG(label)))
					}
				}
			}
		case "angle":
			// angle A B C : theta (vertex at B)
			toks := strings.Fields(rest)
			if len(toks) >= 3 {
				x1, y1, o1 := resolveCoord(toks[0])
				vx, vy, ov := resolveCoord(toks[1])
				x2, y2, o2 := resolveCoord(toks[2])
				if o1 && ov && o2 {
					a1 := math.Atan2(y1-vy, x1-vx)
					a2 := math.Atan2(y2-vy, x2-vx)
					rad := 24.0
					sx, sy := vx+rad*math.Cos(a1), vy+rad*math.Sin(a1)
					ex, ey := vx+rad*math.Cos(a2), vy+rad*math.Sin(a2)
					diff := a2 - a1
					for diff > math.Pi {
						diff -= 2 * math.Pi
					}
					for diff < -math.Pi {
						diff += 2 * math.Pi
					}
					sweep := 1
					if diff < 0 {
						sweep = 0
					}
					elems = append(elems, fmt.Sprintf(`<path d="M %.1f %.1f A %.1f %.1f 0 0 %d %.1f %.1f" fill="none" stroke="%s" stroke-width="1.8"/>`, sx, sy, rad, rad, sweep, ex, ey, pal.accent))
					if label != "" {
						midA := a1 + diff/2
						elems = append(elems, fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13" font-style="italic">%s</text>`, vx+36*math.Cos(midA), vy+36*math.Sin(midA)+4, pal.accent, formatMathSVG(label)))
					}
				}
			}
		}
	}

	if len(elems) == 0 {
		return "", fmt.Errorf("未识别到有效的几何作图语句")
	}
	if title != "" {
		minY -= 24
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

type mathPoint3DJSON struct {
	X     float64  `json:"x"`
	Y     float64  `json:"y"`
	Z     *float64 `json:"z"`
	Label string   `json:"label"`
	Color string   `json:"color"`
}

type mathSpecJSON struct {
	Kind    string            `json:"kind"`
	Title   string            `json:"title"`
	Caption string            `json:"caption"`
	Footer  string            `json:"footer"`
	Expr    string            `json:"expr"`
	U       string            `json:"u"`
	V       string            `json:"v"`
	XLim    []float64         `json:"xlim"`
	YLim    []float64         `json:"ylim"`
	Points  []mathPoint3DJSON `json:"points"`
}

// renderMathFieldSVG renders instant pure-Go 3D surface wireframes and 2D vector fields.
func renderMathFieldSVG(engine, code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var spec mathSpecJSON
	_ = json.Unmarshal([]byte(code), &spec)
	if engine == "plot3d" || spec.Kind == "3d" {
		expr := spec.Expr
		if expr == "" {
			expr = "sin(sqrt(x^2 + y^2))"
		}
		xmin, xmax := -5.0, 5.0
		ymin, ymax := -5.0, 5.0
		if len(spec.XLim) == 2 {
			xmin, xmax = spec.XLim[0], spec.XLim[1]
		}
		if len(spec.YLim) == 2 {
			ymin, ymax = spec.YLim[0], spec.YLim[1]
		}
		n := 22
		type pt2 struct {
			sx, sy, z float64
		}
		grid := make([][]pt2, n)
		zMin, zMax := 1e9, -1e9
		rawZ := make([][]float64, n)
		for i := 0; i < n; i++ {
			rawZ[i] = make([]float64, n)
			x := xmin + (xmax-xmin)*float64(i)/float64(n-1)
			for j := 0; j < n; j++ {
				y := ymin + (ymax-ymin)*float64(j)/float64(n-1)
				z := evalMathExpr(expr, x, y)
				rawZ[i][j] = z
				if z < zMin {
					zMin = z
				}
				if z > zMax {
					zMax = z
				}
			}
		}
		for _, pt := range spec.Points {
			if pt.Z != nil && !math.IsNaN(*pt.Z) && !math.IsInf(*pt.Z, 0) {
				if *pt.Z < zMin {
					zMin = *pt.Z
				}
				if *pt.Z > zMax {
					zMax = *pt.Z
				}
			}
		}
		if math.Abs(zMax-zMin) < 1e-6 {
			zMax = zMin + 1
		}
		for i := 0; i < n; i++ {
			grid[i] = make([]pt2, n)
			nx := -1.0 + 2.0*float64(i)/float64(n-1)
			for j := 0; j < n; j++ {
				ny := -1.0 + 2.0*float64(j)/float64(n-1)
				nz := ((rawZ[i][j]-zMin)/(zMax-zMin) - 0.5) * 1.4
				// Isometric 3D projection
				sx := 260 + (nx-ny)*135
				sy := 230 + (nx+ny)*65 - nz*115
				grid[i][j] = pt2{sx: sx, sy: sy, z: (rawZ[i][j] - zMin) / (zMax - zMin)}
			}
		}
		cap3d := strings.TrimSpace(spec.Caption)
		if cap3d == "" {
			cap3d = strings.TrimSpace(spec.Footer)
		}
		h3d := 400
		if cap3d != "" {
			h3d = 424
		}
		var svg strings.Builder
		svg.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 %d" width="520" height="%d" font-family="Noto Sans SC, sans-serif">`, h3d, h3d))
		svg.WriteString(fmt.Sprintf(`<rect x="0" y="0" width="520" height="%d" fill="%s" rx="8"/>`, h3d, pal.bg))
		ttl := spec.Title
		if ttl == "" {
			ttl = "z = " + expr
		}
		svg.WriteString(fmt.Sprintf(`<text x="260" y="28" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, pal.ink, formatMathSVG(ttl)))
		for i := 0; i < n-1; i++ {
			for j := 0; j < n-1; j++ {
				p1, p2, p3, p4 := grid[i][j], grid[i+1][j], grid[i+1][j+1], grid[i][j+1]
				t := (p1.z + p2.z + p3.z + p4.z) / 4
				rCol := int(35 + 195*t)
				gCol := int(115 + 95*math.Sin(t*math.Pi))
				bCol := int(215 - 155*t)
				fillCol := fmt.Sprintf("rgb(%d,%d,%d)", rCol, gCol, bCol)
				svg.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" fill-opacity="0.72" stroke="%s" stroke-width="0.6" stroke-opacity="0.6"/>`,
					p1.sx, p1.sy, p2.sx, p2.sy, p3.sx, p3.sy, p4.sx, p4.sy, fillCol, pal.ink))
			}
		}
		proj3d := func(x, y, z float64) (float64, float64) {
			nx := 0.0
			if math.Abs(xmax-xmin) >= 1e-6 {
				nx = -1.0 + 2.0*(x-xmin)/(xmax-xmin)
			}
			ny := 0.0
			if math.Abs(ymax-ymin) >= 1e-6 {
				ny = -1.0 + 2.0*(y-ymin)/(ymax-ymin)
			}
			nz := ((z-zMin)/(zMax-zMin) - 0.5) * 1.4
			return 260 + (nx-ny)*135, 230 + (nx+ny)*65 - nz*115
		}
		for _, pt := range spec.Points {
			surfZ := evalMathExpr(expr, pt.X, pt.Y)
			zUse := surfZ
			if pt.Z != nil && !math.IsNaN(*pt.Z) && !math.IsInf(*pt.Z, 0) {
				zUse = *pt.Z
			}
			sx, sy := proj3d(pt.X, pt.Y, zUse)
			col := strings.TrimSpace(pt.Color)
			if col == "" {
				col = "#ef4444"
			}
			if math.Abs(zUse-surfZ) > 1e-4 {
				ssx, ssy := proj3d(pt.X, pt.Y, surfZ)
				svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5" stroke-dasharray="3,2"/>`, ssx, ssy, sx, sy, col))
				svg.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="2.5" fill="none" stroke="%s" stroke-width="1.2"/>`, ssx, ssy, col))
			}
			svg.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="5.5" fill="%s" fill-opacity="0.88"/>`, sx, sy, pal.bg))
			svg.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="3.8" fill="%s" stroke="%s" stroke-width="1"/>`, sx, sy, col, pal.ink))
			lbl := strings.TrimSpace(pt.Label)
			if lbl == "" {
				lbl = fmt.Sprintf("(%.2g, %.2g, %.2g)", pt.X, pt.Y, zUse)
			}
			svg.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" stroke="%s" stroke-width="3" paint-order="stroke" font-size="12" font-weight="bold">%s</text>`, sx+7, sy-7, col, pal.bg, formatMathSVG(lbl)))
		}
		if cap3d != "" {
			svg.WriteString(fmt.Sprintf(`<text x="260" y="414" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, pal.muted, formatMathSVG(cap3d)))
		}
		svg.WriteString(`</svg>`)
		return svg.String(), nil
	}

	// Vector field
	uExpr := spec.U
	vExpr := spec.V
	if uExpr == "" {
		uExpr = "-y"
	}
	if vExpr == "" {
		vExpr = "x"
	}
	xmin, xmax := -3.0, 3.0
	ymin, ymax := -3.0, 3.0
	if len(spec.XLim) == 2 {
		xmin, xmax = spec.XLim[0], spec.XLim[1]
	}
	if len(spec.YLim) == 2 {
		ymin, ymax = spec.YLim[0], spec.YLim[1]
	}
	capVF := strings.TrimSpace(spec.Caption)
	if capVF == "" {
		capVF = strings.TrimSpace(spec.Footer)
	}
	hVF := 400
	if capVF != "" {
		hVF = 424
	}
	var svg strings.Builder
	svg.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 %d" width="460" height="%d" font-family="Noto Sans SC, sans-serif">`, hVF, hVF))
	svg.WriteString(fmt.Sprintf(`<rect x="0" y="0" width="460" height="%d" fill="%s" rx="8"/>`, hVF, pal.bg))
	ttl := spec.Title
	if ttl == "" {
		ttl = fmt.Sprintf("F = (%s, %s)", uExpr, vExpr)
	}
	svg.WriteString(fmt.Sprintf(`<text x="230" y="26" text-anchor="middle" fill="%s" font-size="14" font-weight="bold">%s</text>`, pal.ink, formatMathSVG(ttl)))
	// Axes
	svg.WriteString(fmt.Sprintf(`<line x1="50" y1="215" x2="410" y2="215" stroke="%s" stroke-opacity="0.35" stroke-width="1.2"/>`, pal.muted))
	svg.WriteString(fmt.Sprintf(`<line x1="230" y1="50" x2="230" y2="380" stroke="%s" stroke-opacity="0.35" stroke-width="1.2"/>`, pal.muted))

	gridN := 11
	for i := 0; i < gridN; i++ {
		x := xmin + (xmax-xmin)*float64(i)/float64(gridN-1)
		sx := 65 + 330*float64(i)/float64(gridN-1)
		for j := 0; j < gridN; j++ {
			y := ymin + (ymax-ymin)*float64(j)/float64(gridN-1)
			sy := 365 - 300*float64(j)/float64(gridN-1)
			u := evalMathExpr(uExpr, x, y)
			v := evalMathExpr(vExpr, x, y)
			mag := math.Hypot(u, v)
			if mag < 1e-6 {
				continue
			}
			ux, uy := u/mag, -v/mag
			alen := math.Min(24, 9+mag*3.5)
			ex, ey := sx+ux*alen, sy+uy*alen
			svg.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>`, sx, sy, ex, ey, pal.accent))
			svg.WriteString(svgArrowHead(ex, ey, ux, uy, pal.accent))
		}
	}
	if capVF != "" {
		svg.WriteString(fmt.Sprintf(`<text x="230" y="414" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, pal.muted, formatMathSVG(capVF)))
	}
	svg.WriteString(`</svg>`)
	return svg.String(), nil
}
