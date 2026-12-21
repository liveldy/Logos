package tools

import (
	"fmt"
	"html"
	"math"
	"regexp"
	"strconv"
	"strings"
)

type drawItem struct {
	id      string
	cmd     string
	x1, y1  float64
	x2, y2  float64
	w, h    float64
	r       float64
	points  [][2]float64
	label   string
	stroke  string
	fill    string
	sw      float64
	dashed  bool
	both    bool
	arrow   bool
	round   float64
	opacity float64
	fs      float64
	bold    bool
	dir     string
	pts     int
}

var (
	reDrawCmd   = regexp.MustCompile(`^([a-zA-Z_]+)\s*(.*)$`)
	reDrawPair  = regexp.MustCompile(`^\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)(.*)$`)
	reDrawPairs = regexp.MustCompile(`\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)`)
)

func drawSplitMeta(line string) (core, label string, flags []string) {
	if idx := strings.Index(line, "|"); idx >= 0 {
		rawFlags := strings.Split(line[idx+1:], ",")
		for _, f := range rawFlags {
			if tr := strings.TrimSpace(f); tr != "" {
				flags = append(flags, tr)
			}
		}
		line = strings.TrimSpace(line[:idx])
	}
	if idx := strings.Index(line, ":"); idx >= 0 {
		label = strings.TrimSpace(line[idx+1:])
		line = strings.TrimSpace(line[:idx])
	}
	return line, label, flags
}

func drawStrFlag(flags []string, prefix, def string) string {
	key := strings.ToLower(prefix) + "="
	for _, f := range flags {
		tr := strings.TrimSpace(f)
		if strings.HasPrefix(strings.ToLower(tr), key) {
			return strings.TrimSpace(tr[len(key):])
		}
	}
	return def
}

func drawNumFlag(flags []string, prefix string, def float64) float64 {
	raw := drawStrFlag(flags, prefix, "")
	if raw == "" {
		return def
	}
	if v, err := strconv.ParseFloat(raw, 64); err == nil && !math.IsNaN(v) && !math.IsInf(v, 0) {
		return v
	}
	return def
}

func drawHasFlag(flags []string, name string) bool {
	low := strings.ToLower(name)
	for _, f := range flags {
		if strings.ToLower(strings.TrimSpace(f)) == low {
			return true
		}
	}
	return false
}

func drawSmoothPenPath(pts [][2]float64) string {
	if len(pts) == 0 {
		return ""
	}
	if len(pts) == 1 {
		return fmt.Sprintf("M %.1f %.1f L %.1f %.1f", pts[0][0], pts[0][1], pts[0][0]+0.1, pts[0][1])
	}
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("M %.1f %.1f", pts[0][0], pts[0][1]))
	if len(pts) == 2 {
		sb.WriteString(fmt.Sprintf(" L %.1f %.1f", pts[1][0], pts[1][1]))
		return sb.String()
	}
	for i := 1; i < len(pts)-1; i++ {
		mx := (pts[i][0] + pts[i+1][0]) / 2
		my := (pts[i][1] + pts[i+1][1]) / 2
		sb.WriteString(fmt.Sprintf(" Q %.1f %.1f %.1f %.1f", pts[i][0], pts[i][1], mx, my))
	}
	last := pts[len(pts)-1]
	sb.WriteString(fmt.Sprintf(" L %.1f %.1f", last[0], last[1]))
	return sb.String()
}

func drawStarPoints(cx, cy, outerR float64, n int) string {
	if n < 3 {
		n = 5
	}
	innerR := outerR * 0.42
	var pts []string
	for i := 0; i < n*2; i++ {
		ang := -math.Pi/2 + float64(i)*math.Pi/float64(n)
		r := outerR
		if i%2 == 1 {
			r = innerR
		}
		pts = append(pts, fmt.Sprintf("%.1f,%.1f", cx+r*math.Cos(ang), cy+r*math.Sin(ang)))
	}
	return strings.Join(pts, " ")
}

func renderDrawSVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var title, caption, customBg string
	canvasW, canvasH := 640.0, 400.0
	hasCanvas := false
	var items []drawItem

	lines := strings.Split(strings.ReplaceAll(code, "\r", ""), "\n")
	seq := 1
	for _, rawLine := range lines {
		tr := strings.TrimSpace(strings.TrimRight(strings.TrimSpace(rawLine), ";"))
		if tr == "" || strings.HasPrefix(tr, "//") || strings.HasPrefix(tr, "#") {
			continue
		}
		low := strings.ToLower(tr)
		if strings.HasPrefix(low, "title:") {
			title = strings.TrimSpace(tr[6:])
			continue
		}
		if strings.HasPrefix(low, "caption:") {
			caption = strings.TrimSpace(tr[8:])
			continue
		}
		if strings.HasPrefix(low, "footer:") {
			caption = strings.TrimSpace(tr[7:])
			continue
		}
		core, label, flags := drawSplitMeta(tr)
		mc := reDrawCmd.FindStringSubmatch(core)
		if mc == nil {
			continue
		}
		cmd := strings.ToLower(mc[1])
		rest := strings.TrimSpace(mc[2])
		if cmd == "canvas" || cmd == "size" {
			flds := strings.Fields(rest)
			if len(flds) >= 2 {
				if vw, err := strconv.ParseFloat(flds[0], 64); err == nil && vw >= 160 {
					canvasW = vw
				}
				if vh, err := strconv.ParseFloat(flds[1], 64); err == nil && vh >= 120 {
					canvasH = vh
				}
				hasCanvas = true
			}
			if bgFlag := drawStrFlag(flags, "bg", ""); bgFlag != "" {
				customBg = bgFlag
				pal = resolveEffectiveEngPalette(theme, customBg)
			}
			continue
		}

		it := drawItem{
			id:      fmt.Sprintf("d_%d", seq),
			cmd:     cmd,
			label:   label,
			stroke:  drawStrFlag(flags, "stroke", drawStrFlag(flags, "color", pal.ink)),
			fill:    drawStrFlag(flags, "fill", "none"),
			sw:      math.Max(0.5, drawNumFlag(flags, "sw", 2.2)),
			dashed:  drawHasFlag(flags, "dashed"),
			both:    drawHasFlag(flags, "both"),
			arrow:   drawHasFlag(flags, "arrow"),
			round:   math.Max(0, drawNumFlag(flags, "round", 0)),
			opacity: math.Min(1, math.Max(0.05, drawNumFlag(flags, "opacity", 1))),
			fs:      math.Max(9, drawNumFlag(flags, "fs", 15)),
			bold:    drawHasFlag(flags, "bold"),
			dir:     drawStrFlag(flags, "dir", "up"),
			pts:     int(drawNumFlag(flags, "pts", 5)),
		}
		seq++

		switch cmd {
		case "pen", "freehand", "polyline", "polygon":
			for _, m := range reDrawPairs.FindAllStringSubmatch(rest, -1) {
				x, _ := strconv.ParseFloat(m[1], 64)
				y, _ := strconv.ParseFloat(m[2], 64)
				it.points = append(it.points, [2]float64{x, y})
			}
			if len(it.points) > 0 {
				it.x1, it.y1 = it.points[0][0], it.points[0][1]
				items = append(items, it)
			}
		case "line", "arrow", "dashed_line":
			if cmd == "dashed_line" {
				it.cmd = "line"
				it.dashed = true
			}
			if strings.Contains(rest, "->") {
				parts := strings.SplitN(rest, "->", 2)
				m1 := reDrawPair.FindStringSubmatch(strings.TrimSpace(parts[0]))
				m2 := reDrawPair.FindStringSubmatch(strings.TrimSpace(parts[1]))
				if m1 != nil && m2 != nil {
					it.x1, _ = strconv.ParseFloat(m1[1], 64)
					it.y1, _ = strconv.ParseFloat(m1[2], 64)
					it.x2, _ = strconv.ParseFloat(m2[1], 64)
					it.y2, _ = strconv.ParseFloat(m2[2], 64)
					items = append(items, it)
				}
			} else {
				matches := reDrawPairs.FindAllStringSubmatch(rest, -1)
				if len(matches) >= 2 {
					it.x1, _ = strconv.ParseFloat(matches[0][1], 64)
					it.y1, _ = strconv.ParseFloat(matches[0][2], 64)
					it.x2, _ = strconv.ParseFloat(matches[1][1], 64)
					it.y2, _ = strconv.ParseFloat(matches[1][2], 64)
					items = append(items, it)
				}
			}
		case "rect", "round_rect", "triangle", "diamond":
			if m := reDrawPair.FindStringSubmatch(rest); m != nil {
				it.x1, _ = strconv.ParseFloat(m[1], 64)
				it.y1, _ = strconv.ParseFloat(m[2], 64)
				dims := strings.Fields(strings.TrimSpace(m[3]))
				it.w, it.h = 100, 70
				if len(dims) >= 1 {
					if v, err := strconv.ParseFloat(dims[0], 64); err == nil && v > 0 {
						it.w = v
					}
				}
				if len(dims) >= 2 {
					if v, err := strconv.ParseFloat(dims[1], 64); err == nil && v > 0 {
						it.h = v
					}
				}
				if cmd == "round_rect" && it.round == 0 {
					it.round = 12
					it.cmd = "rect"
				}
				items = append(items, it)
			}
		case "ellipse", "circle", "star":
			if m := reDrawPair.FindStringSubmatch(rest); m != nil {
				it.x1, _ = strconv.ParseFloat(m[1], 64)
				it.y1, _ = strconv.ParseFloat(m[2], 64)
				dims := strings.Fields(strings.TrimSpace(m[3]))
				if cmd == "ellipse" {
					it.w, it.h = 50, 35
					if len(dims) >= 1 {
						if v, err := strconv.ParseFloat(dims[0], 64); err == nil && v > 0 {
							it.w = v
						}
					}
					if len(dims) >= 2 {
						if v, err := strconv.ParseFloat(dims[1], 64); err == nil && v > 0 {
							it.h = v
						}
					} else {
						it.h = it.w
					}
				} else {
					it.r = 40
					if len(dims) >= 1 {
						if v, err := strconv.ParseFloat(dims[0], 64); err == nil && v > 0 {
							it.r = v
						}
					}
				}
				items = append(items, it)
			}
		case "text":
			if m := reDrawPair.FindStringSubmatch(rest); m != nil {
				it.x1, _ = strconv.ParseFloat(m[1], 64)
				it.y1, _ = strconv.ParseFloat(m[2], 64)
				items = append(items, it)
			}
		}
	}

	if len(items) == 0 && !hasCanvas {
		return "", fmt.Errorf("未识别到自定义绘图指令")
	}

	bg := pal.bg
	if customBg != "" {
		bg = customBg
	}

	var elems strings.Builder
	for _, it := range items {
		dashAttr := ""
		if it.dashed {
			dashAttr = fmt.Sprintf(` stroke-dasharray="%.1f,%.1f"`, it.sw*3, it.sw*2)
		}
		opAttr := ""
		if it.opacity < 0.999 {
			opAttr = fmt.Sprintf(` opacity="%.2f"`, it.opacity)
		}
		fillVal := html.EscapeString(it.fill)
		strokeVal := html.EscapeString(it.stroke)

		switch it.cmd {
		case "pen", "freehand":
			d := drawSmoothPenPath(it.points)
			elems.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-linecap="round" stroke-linejoin="round"%s%s/>`, d, strokeVal, it.sw, dashAttr, opAttr))
		case "polyline":
			var pts []string
			for _, p := range it.points {
				pts = append(pts, fmt.Sprintf("%.1f,%.1f", p[0], p[1]))
			}
			elems.WriteString(fmt.Sprintf(`<polyline points="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-linecap="round" stroke-linejoin="round"%s%s/>`, strings.Join(pts, " "), strokeVal, it.sw, dashAttr, opAttr))
			if it.arrow && len(it.points) >= 2 {
				n := len(it.points)
				dx, dy := it.points[n-1][0]-it.points[n-2][0], it.points[n-1][1]-it.points[n-2][1]
				dist := math.Hypot(dx, dy)
				if dist > 1e-3 {
					elems.WriteString(drawArrowTipGo(it.points[n-1][0], it.points[n-1][1], dx/dist, dy/dist, it.stroke, it.sw))
				}
			}
		case "polygon":
			var pts []string
			for _, p := range it.points {
				pts = append(pts, fmt.Sprintf("%.1f,%.1f", p[0], p[1]))
			}
			elems.WriteString(fmt.Sprintf(`<polygon points="%s" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"%s%s/>`, strings.Join(pts, " "), fillVal, strokeVal, it.sw, dashAttr, opAttr))
		case "line", "arrow":
			elems.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f" stroke-linecap="round"%s%s/>`, it.x1, it.y1, it.x2, it.y2, strokeVal, it.sw, dashAttr, opAttr))
			dx, dy := it.x2-it.x1, it.y2-it.y1
			dist := math.Hypot(dx, dy)
			if dist > 1e-3 && (it.cmd == "arrow" || it.arrow || it.both) {
				ux, uy := dx/dist, dy/dist
				elems.WriteString(drawArrowTipGo(it.x2, it.y2, ux, uy, it.stroke, it.sw))
				if it.both {
					elems.WriteString(drawArrowTipGo(it.x1, it.y1, -ux, -uy, it.stroke, it.sw))
				}
			}
			if it.label != "" {
				mx, my := (it.x1+it.x2)/2, (it.y1+it.y2)/2-8
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="13">%s</text>`, mx, my, strokeVal, formatMathSVG(it.label)))
			}
		case "rect":
			rxAttr := ""
			if it.round > 0 {
				rxAttr = fmt.Sprintf(` rx="%.1f"`, it.round)
			}
			elems.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f"%s fill="%s" stroke="%s" stroke-width="%.1f"%s%s/>`, it.x1, it.y1, it.w, it.h, rxAttr, fillVal, strokeVal, it.sw, dashAttr, opAttr))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" font-size="13.5">%s</text>`, it.x1+it.w/2, it.y1+it.h/2, strokeVal, formatMathSVG(it.label)))
			}
		case "ellipse":
			elems.WriteString(fmt.Sprintf(`<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="%.1f"%s%s/>`, it.x1, it.y1, it.w, it.h, fillVal, strokeVal, it.sw, dashAttr, opAttr))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" font-size="13.5">%s</text>`, it.x1, it.y1, strokeVal, formatMathSVG(it.label)))
			}
		case "circle":
			elems.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="%.1f"%s%s/>`, it.x1, it.y1, it.r, fillVal, strokeVal, it.sw, dashAttr, opAttr))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" font-size="13.5">%s</text>`, it.x1, it.y1, strokeVal, formatMathSVG(it.label)))
			}
		case "triangle":
			var p1, p2, p3 [2]float64
			switch it.dir {
			case "down":
				p1, p2, p3 = [2]float64{it.x1 + it.w/2, it.y1 + it.h}, [2]float64{it.x1, it.y1}, [2]float64{it.x1 + it.w, it.y1}
			case "right":
				p1, p2, p3 = [2]float64{it.x1 + it.w, it.y1 + it.h/2}, [2]float64{it.x1, it.y1}, [2]float64{it.x1, it.y1 + it.h}
			case "left":
				p1, p2, p3 = [2]float64{it.x1, it.y1 + it.h/2}, [2]float64{it.x1 + it.w, it.y1}, [2]float64{it.x1 + it.w, it.y1 + it.h}
			default:
				p1, p2, p3 = [2]float64{it.x1 + it.w/2, it.y1}, [2]float64{it.x1, it.y1 + it.h}, [2]float64{it.x1 + it.w, it.y1 + it.h}
			}
			elems.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"%s%s/>`, p1[0], p1[1], p2[0], p2[1], p3[0], p3[1], fillVal, strokeVal, it.sw, dashAttr, opAttr))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" font-size="13">%s</text>`, it.x1+it.w/2, it.y1+it.h*0.6, strokeVal, formatMathSVG(it.label)))
			}
		case "diamond":
			cx, cy := it.x1+it.w/2, it.y1+it.h/2
			elems.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"%s%s/>`, cx, it.y1, it.x1+it.w, cy, cx, it.y1+it.h, it.x1, cy, fillVal, strokeVal, it.sw, dashAttr, opAttr))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" font-size="13">%s</text>`, cx, cy, strokeVal, formatMathSVG(it.label)))
			}
		case "star":
			pts := drawStarPoints(it.x1, it.y1, it.r, it.pts)
			elems.WriteString(fmt.Sprintf(`<polygon points="%s" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"%s%s/>`, pts, fillVal, strokeVal, it.sw, dashAttr, opAttr))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" font-size="12.5">%s</text>`, it.x1, it.y1, strokeVal, formatMathSVG(it.label)))
			}
		case "text":
			fw := "normal"
			if it.bold {
				fw = "bold"
			}
			elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" font-size="%.1f" font-weight="%s"%s>%s</text>`, it.x1, it.y1, strokeVal, it.fs, fw, opAttr, formatMathSVG(it.label)))
		}
	}

	if len(items) == 0 {
		return "", fmt.Errorf("draw 绘图未解析到任何有效图元（请检查语法：line/arrow/pen/circle/rect/text (x,y) : 标签）")
	}
	topPad := 0.0
	if title != "" {
		topPad = 28
	}
	botPad := 0.0
	if caption != "" {
		botPad = 26
	}
	totalH := canvasH + topPad + botPad
	var out strings.Builder
	out.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %.0f %.0f" width="%.0f" height="%.0f" font-family="Noto Sans SC, sans-serif">`, canvasW, totalH, canvasW, totalH))
	out.WriteString(fmt.Sprintf(`<rect x="0" y="0" width="%.0f" height="%.0f" fill="%s" rx="8"/>`, canvasW, totalH, html.EscapeString(bg)))
	if title != "" {
		out.WriteString(fmt.Sprintf(`<text x="%.1f" y="22" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, canvasW/2, pal.ink, formatMathSVG(title)))
	}
	out.WriteString(fmt.Sprintf(`<g transform="translate(0, %.1f)">%s</g>`, topPad, elems.String()))
	if caption != "" {
		out.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, canvasW/2, totalH-9, pal.muted, formatMathSVG(caption)))
	}
	out.WriteString(`</svg>`)
	return out.String(), nil
}

func drawArrowTipGo(x, y, ux, uy float64, col string, sw float64) string {
	s := math.Max(9.0, 5.5+sw*1.7)
	w := s * 0.45
	bx, by := x-ux*s, y-uy*s
	px, py := -uy*w, ux*w
	return fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s"/>`, x, y, bx+px, by+py, bx-px, by-py, html.EscapeString(col))
}
