package tools

import (
	"fmt"
	"html"
	"math"
	"regexp"
	"strconv"
	"strings"
)

type geoItem struct {
	id         string
	cmd        string // map_base | map_image | map_poly | strata_rect | geoline | map_marker | compass | scalebar | legend | label
	kind       string // preset/line_kind/marker_kind
	x, y       float64
	w, h       float64
	r          float64
	points     [][2]float64
	label      string
	litho      string
	color      string
	stroke     string
	sw         float64
	opacity    float64
	dashed     bool
	graticule  bool
	strike     float64
	dip        float64
	sense      string
	side       string
	size       float64
	fs         float64
	bold       bool
	lat0, lon0 float64
	spanLat    float64
	spanLon    float64
	itemsRaw   string
}

var (
	reGeoCmd   = regexp.MustCompile(`^([a-zA-Z_]+)\s*(.*)$`)
	reGeoSub   = regexp.MustCompile(`^([a-zA-Z0-9_-]+)\s+(.+)$`)
	reGeoPair  = regexp.MustCompile(`^\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)(.*)$`)
	reGeoPairs = regexp.MustCompile(`\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)`)
)

func geoLithoDefaultColor(litho string) string {
	switch strings.ToLower(litho) {
	case "sandstone":
		return "#fde68a"
	case "shale":
		return "#cbd5e1"
	case "limestone":
		return "#bae6fd"
	case "dolomite":
		return "#c7d2fe"
	case "conglomerate":
		return "#fed7aa"
	case "granite":
		return "#fecaca"
	case "basalt":
		return "#94a3b8"
	case "metamorphic":
		return "#d8b4fe"
	case "coal":
		return "#334155"
	case "loess":
		return "#fef08a"
	case "evaporite", "salt":
		return "#f5d0fe"
	case "alluvium":
		return "#fef9c3"
	case "water":
		return "#7dd3fc"
	default:
		return "#e2e8f0"
	}
}

func geoBuildLithoPattern(id, litho, bgFill, strokeCol string) (string, float64, float64) {
	sc := html.EscapeString(strokeCol)
	bf := html.EscapeString(bgFill)
	switch strings.ToLower(litho) {
	case "sandstone":
		return fmt.Sprintf(`<pattern id="%s" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="%s"/><circle cx="3" cy="4" r="0.9" fill="%s"/><circle cx="11" cy="3" r="0.8" fill="%s"/><circle cx="7" cy="10" r="0.9" fill="%s"/><circle cx="14" cy="13" r="0.8" fill="%s"/></pattern>`, id, bf, sc, sc, sc, sc), 16, 16
	case "shale":
		return fmt.Sprintf(`<pattern id="%s" width="22" height="12" patternUnits="userSpaceOnUse"><rect width="22" height="12" fill="%s"/><line x1="2" y1="3" x2="10" y2="3" stroke="%s" stroke-width="1"/><line x1="12" y1="9" x2="20" y2="9" stroke="%s" stroke-width="1"/></pattern>`, id, bf, sc, sc), 22, 12
	case "limestone":
		return fmt.Sprintf(`<pattern id="%s" width="24" height="14" patternUnits="userSpaceOnUse"><rect width="24" height="14" fill="%s"/><line x1="0" y1="7" x2="24" y2="7" stroke="%s" stroke-width="0.9"/><line x1="0" y1="14" x2="24" y2="14" stroke="%s" stroke-width="0.9"/><line x1="6" y1="0" x2="6" y2="7" stroke="%s" stroke-width="0.9"/><line x1="18" y1="7" x2="18" y2="14" stroke="%s" stroke-width="0.9"/></pattern>`, id, bf, sc, sc, sc, sc), 24, 14
	case "dolomite":
		return fmt.Sprintf(`<pattern id="%s" width="24" height="14" patternUnits="userSpaceOnUse"><rect width="24" height="14" fill="%s"/><line x1="0" y1="7" x2="24" y2="7" stroke="%s" stroke-width="0.9"/><line x1="0" y1="14" x2="24" y2="14" stroke="%s" stroke-width="0.9"/><line x1="8" y1="0" x2="4" y2="7" stroke="%s" stroke-width="0.9"/><line x1="20" y1="7" x2="16" y2="14" stroke="%s" stroke-width="0.9"/></pattern>`, id, bf, sc, sc, sc, sc), 24, 14
	case "conglomerate":
		return fmt.Sprintf(`<pattern id="%s" width="24" height="20" patternUnits="userSpaceOnUse"><rect width="24" height="20" fill="%s"/><ellipse cx="6" cy="6" rx="4" ry="2.6" fill="none" stroke="%s" stroke-width="1"/><ellipse cx="17" cy="14" rx="4.5" ry="3" fill="none" stroke="%s" stroke-width="1"/><circle cx="18" cy="5" r="1.2" fill="%s"/><circle cx="5" cy="16" r="1.1" fill="%s"/></pattern>`, id, bf, sc, sc, sc, sc), 24, 20
	case "granite":
		return fmt.Sprintf(`<pattern id="%s" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="%s"/><path d="M5,2 v6 M2,5 h6 M11,11 l4,4 M15,11 l-4,4" stroke="%s" stroke-width="1"/></pattern>`, id, bf, sc), 18, 18
	case "basalt":
		return fmt.Sprintf(`<pattern id="%s" width="18" height="16" patternUnits="userSpaceOnUse"><rect width="18" height="16" fill="%s"/><path d="M2,3 l3,6 l3,-6 M10,10 l3,5 l3,-5" fill="none" stroke="%s" stroke-width="1.1"/></pattern>`, id, bf, sc), 18, 16
	case "metamorphic":
		return fmt.Sprintf(`<pattern id="%s" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="%s"/><path d="M0,4 Q6,1 12,4 T24,4 M0,10 Q6,7 12,10 T24,10" fill="none" stroke="%s" stroke-width="0.95"/></pattern>`, id, bf, sc), 24, 12
	case "coal":
		return fmt.Sprintf(`<pattern id="%s" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="%s"/><line x1="0" y1="3" x2="12" y2="3" stroke="#e2e8f0" stroke-width="0.8" stroke-opacity="0.35"/><line x1="0" y1="9" x2="12" y2="9" stroke="#e2e8f0" stroke-width="0.8" stroke-opacity="0.35"/></pattern>`, id, bf), 12, 12
	case "loess":
		return fmt.Sprintf(`<pattern id="%s" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="%s"/><line x1="4" y1="2" x2="4" y2="8" stroke="%s" stroke-width="0.9"/><line x1="12" y1="8" x2="12" y2="14" stroke="%s" stroke-width="0.9"/><circle cx="11" cy="4" r="0.7" fill="%s"/></pattern>`, id, bf, sc, sc, sc), 16, 16
	case "evaporite", "salt":
		return fmt.Sprintf(`<pattern id="%s" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="%s"/><path d="M0,0 L16,16 M16,0 L0,16" stroke="%s" stroke-width="0.7" stroke-opacity="0.7"/></pattern>`, id, bf, sc), 16, 16
	case "alluvium":
		return fmt.Sprintf(`<pattern id="%s" width="20" height="16" patternUnits="userSpaceOnUse"><rect width="20" height="16" fill="%s"/><circle cx="4" cy="5" r="1.2" fill="none" stroke="%s" stroke-width="0.8"/><circle cx="14" cy="12" r="1.1" fill="%s"/><path d="M12,4 l3,0 l-1.5,2.5 z" fill="%s"/></pattern>`, id, bf, sc, sc, sc), 20, 16
	default:
		return "", 0, 0
	}
}

func geoPolyStr(pts [][2]float64, x0, y0, w, h float64, closePath bool) string {
	if len(pts) == 0 {
		return ""
	}
	var sb strings.Builder
	for i, p := range pts {
		px := x0 + p[0]*w
		py := y0 + p[1]*h
		if i == 0 {
			sb.WriteString(fmt.Sprintf("M %.1f %.1f", px, py))
		} else {
			sb.WriteString(fmt.Sprintf(" L %.1f %.1f", px, py))
		}
	}
	if closePath {
		sb.WriteString(" Z")
	}
	return sb.String()
}

func renderGeoBasemapGo(it geoItem, pal engPalette, clipId string) string {
	var sb strings.Builder
	x, y, w, h := it.x, it.y, it.w, it.h
	bgCol := it.color
	if bgCol == "" {
		if it.kind == "world_plates" {
			bgCol = "#dbeafe"
		} else {
			bgCol = pal.boxBg
		}
	}
	strokeCol := it.stroke
	if strokeCol == "" {
		strokeCol = pal.ink
	}

	sb.WriteString(fmt.Sprintf(`<defs><clipPath id="%s"><rect x="%.1f" y="%.1f" width="%.1f" height="%.1f"/></clipPath></defs>`, clipId, x, y, w, h))
	sb.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" fill-opacity="%.2f" stroke="%s" stroke-width="1.4"/>`,
		x, y, w, h, html.EscapeString(bgCol), it.opacity, html.EscapeString(strokeCol)))

	var inner strings.Builder
	if it.graticule {
		cols, rows := 4, 3
		for c := 1; c < cols; c++ {
			gx := x + w*float64(c)/float64(cols)
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-opacity="0.22" stroke-width="0.8" stroke-dasharray="3,3"/>`, gx, y, gx, y+h, html.EscapeString(strokeCol)))
		}
		for r := 1; r < rows; r++ {
			gy := y + h*float64(r)/float64(rows)
			inner.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-opacity="0.22" stroke-width="0.8" stroke-dasharray="3,3"/>`, x, gy, x+w, gy, html.EscapeString(strokeCol)))
		}
	}

	switch strings.ToLower(it.kind) {
	case "china_tectonic":
		chinaOutline := [][2]float64{
			{0.10, 0.36}, {0.14, 0.28}, {0.22, 0.25}, {0.28, 0.14}, {0.36, 0.16}, {0.42, 0.24},
			{0.54, 0.25}, {0.64, 0.16}, {0.72, 0.08}, {0.82, 0.08}, {0.88, 0.15}, {0.90, 0.24},
			{0.81, 0.29}, {0.77, 0.37}, {0.73, 0.42}, {0.79, 0.48}, {0.83, 0.59}, {0.80, 0.72},
			{0.72, 0.82}, {0.61, 0.87}, {0.53, 0.85}, {0.46, 0.90}, {0.38, 0.86}, {0.34, 0.76},
			{0.23, 0.71}, {0.14, 0.62}, {0.09, 0.48},
		}
		taiwan := [][2]float64{{0.84, 0.73}, {0.87, 0.70}, {0.86, 0.80}, {0.83, 0.79}}
		hainan := [][2]float64{{0.58, 0.90}, {0.62, 0.90}, {0.61, 0.95}, {0.57, 0.94}}
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="#fef3c7" fill-opacity="0.65" stroke="%s" stroke-width="1.3"/>`, geoPolyStr(chinaOutline, x, y, w, h, true), html.EscapeString(strokeCol)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="#fef3c7" fill-opacity="0.7" stroke="%s" stroke-width="1"/>`, geoPolyStr(taiwan, x, y, w, h, true), html.EscapeString(strokeCol)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="#fef3c7" fill-opacity="0.7" stroke="%s" stroke-width="1"/>`, geoPolyStr(hainan, x, y, w, h, true), html.EscapeString(strokeCol)))
		// Major rivers
		huanghe := [][2]float64{{0.30, 0.56}, {0.40, 0.52}, {0.48, 0.45}, {0.56, 0.44}, {0.62, 0.50}, {0.74, 0.43}}
		changjiang := [][2]float64{{0.24, 0.60}, {0.37, 0.68}, {0.48, 0.72}, {0.60, 0.69}, {0.71, 0.64}, {0.81, 0.60}}
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#0ea5e9" stroke-width="1.1" stroke-opacity="0.7"/>`, geoPolyStr(huanghe, x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#0ea5e9" stroke-width="1.2" stroke-opacity="0.75"/>`, geoPolyStr(changjiang, x, y, w, h, false)))
		// Tectonic fault sutures
		himalaya := [][2]float64{{0.12, 0.61}, {0.22, 0.69}, {0.33, 0.73}, {0.41, 0.71}}
		altun := [][2]float64{{0.16, 0.48}, {0.30, 0.46}, {0.42, 0.44}}
		tanlu := [][2]float64{{0.68, 0.68}, {0.72, 0.49}, {0.76, 0.33}, {0.80, 0.21}}
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="6,3"/>`, geoPolyStr(himalaya, x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#dc2626" stroke-width="1.2"/>`, geoPolyStr(altun, x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#dc2626" stroke-width="1.3"/>`, geoPolyStr(tanlu, x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="10" fill="%s" opacity="0.75">塔里木</text>`, x+w*0.21, y+h*0.41, html.EscapeString(strokeCol)))
		inner.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="10" fill="%s" opacity="0.75">青藏块体</text>`, x+w*0.21, y+h*0.60, html.EscapeString(strokeCol)))
		inner.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="10" fill="%s" opacity="0.75">华北块体</text>`, x+w*0.58, y+h*0.39, html.EscapeString(strokeCol)))
		inner.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="10" fill="%s" opacity="0.75">扬子块体</text>`, x+w*0.56, y+h*0.74, html.EscapeString(strokeCol)))

	case "world_plates":
		na := [][2]float64{{0.10, 0.20}, {0.26, 0.16}, {0.32, 0.30}, {0.24, 0.44}, {0.18, 0.42}, {0.14, 0.32}}
		sa := [][2]float64{{0.25, 0.50}, {0.34, 0.55}, {0.36, 0.72}, {0.29, 0.87}, {0.24, 0.72}}
		ea := [][2]float64{{0.44, 0.17}, {0.66, 0.15}, {0.86, 0.21}, {0.84, 0.42}, {0.68, 0.48}, {0.52, 0.40}, {0.44, 0.33}}
		af := [][2]float64{{0.45, 0.42}, {0.58, 0.44}, {0.62, 0.62}, {0.54, 0.78}, {0.48, 0.62}, {0.43, 0.52}}
		au := [][2]float64{{0.77, 0.62}, {0.88, 0.61}, {0.90, 0.76}, {0.79, 0.77}}
		for _, poly := range [][][2]float64{na, sa, ea, af, au} {
			inner.WriteString(fmt.Sprintf(`<path d="%s" fill="#fde68a" fill-opacity="0.72" stroke="%s" stroke-width="0.95"/>`, geoPolyStr(poly, x, y, w, h, true), html.EscapeString(strokeCol)))
		}
		// Plate boundaries
		ridge := [][2]float64{{0.38, 0.10}, {0.35, 0.35}, {0.40, 0.55}, {0.38, 0.85}}
		pac := [][2]float64{{0.10, 0.26}, {0.06, 0.55}, {0.16, 0.82}, {0.92, 0.35}, {0.82, 0.56}, {0.92, 0.78}}
		alpine := [][2]float64{{0.42, 0.39}, {0.58, 0.43}, {0.72, 0.47}, {0.80, 0.54}}
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#ea580c" stroke-width="1.6"/>`, geoPolyStr(ridge, x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="5,3"/>`, geoPolyStr(pac[:3], x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="5,3"/>`, geoPolyStr(pac[3:], x, y, w, h, false)))
		inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#b91c1c" stroke-width="1.5"/>`, geoPolyStr(alpine, x, y, w, h, false)))

	case "topo_contour":
		cx, cy := x+w*0.52, y+h*0.48
		radii := [][3]float64{{0.38, 0.34, 800}, {0.29, 0.25, 1000}, {0.20, 0.17, 1200}, {0.11, 0.09, 1400}}
		for idx, rr := range radii {
			rx, ry := w*rr[0], h*rr[1]
			d := fmt.Sprintf("M %.1f %.1f C %.1f %.1f, %.1f %.1f, %.1f %.1f C %.1f %.1f, %.1f %.1f, %.1f %.1f Z",
				cx-rx, cy, cx-rx*0.4, cy-ry*1.1, cx+rx*0.8, cy-ry*0.95, cx+rx, cy+ry*0.1,
				cx+rx*0.6, cy+ry*1.05, cx-rx*0.7, cy+ry*0.9, cx-rx, cy)
			sw := 0.9
			if idx%2 == 0 {
				sw = 1.4
			}
			inner.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="#92400e" stroke-opacity="0.72" stroke-width="%.1f"/>`, d, sw))
			if idx%2 == 0 {
				inner.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="9" fill="#92400e">%.0f</text>`, cx+rx*0.65, cy-ry*0.45, rr[2]))
			}
		}
		inner.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="#b45309"/>`, cx, cy-4, cx-4, cy+3, cx+4, cy+3))
		inner.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="10" fill="%s">1542 m</text>`, cx+6, cy+3, html.EscapeString(strokeCol)))

	case "basin_grid":
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f %.1f Q %.1f %.1f %.1f %.1f L %.1f %.1f L %.1f %.1f Z" fill="#fef3c7" fill-opacity="0.45" stroke="none"/>`,
			x, y+h*0.35, x+w*0.5, y+h*0.88, x+w, y+h*0.32, x+w, y+h, x, y+h))
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f %.1f Q %.1f %.1f %.1f %.1f" fill="none" stroke="%s" stroke-width="1.2" stroke-opacity="0.5"/>`,
			x, y+h*0.35, x+w*0.5, y+h*0.88, x+w, y+h*0.32, html.EscapeString(strokeCol)))
		inner.WriteString(fmt.Sprintf(`<path d="M %.1f %.1f Q %.1f %.1f %.1f %.1f" fill="none" stroke="%s" stroke-width="1.1" stroke-dasharray="5,3" stroke-opacity="0.45"/>`,
			x, y+h*0.55, x+w*0.5, y+h*0.95, x+w, y+h*0.52, html.EscapeString(strokeCol)))
	}

	sb.WriteString(fmt.Sprintf(`<g clip-path="url(#%s)">%s</g>`, clipId, inner.String()))

	// Zebra cartographic border frame when graticule enabled
	if it.graticule {
		cols, rows := 4, 3
		segW := w / float64(cols)
		segH := h / float64(rows)
		for c := 0; c < cols; c++ {
			fillB := "#ffffff"
			if c%2 == 0 {
				fillB = strokeCol
			}
			sb.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="4" fill="%s" stroke="%s" stroke-width="0.6"/>`, x+float64(c)*segW, y, segW, fillB, html.EscapeString(strokeCol)))
			sb.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="4" fill="%s" stroke="%s" stroke-width="0.6"/>`, x+float64(c)*segW, y+h-4, segW, fillB, html.EscapeString(strokeCol)))
		}
		for r := 0; r < rows; r++ {
			fillB := "#ffffff"
			if r%2 == 0 {
				fillB = strokeCol
			}
			sb.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="4" height="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>`, x, y+float64(r)*segH, segH, fillB, html.EscapeString(strokeCol)))
			sb.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="4" height="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>`, x+w-4, y+float64(r)*segH, segH, fillB, html.EscapeString(strokeCol)))
		}
		if it.spanLon > 0 {
			for c := 0; c <= cols; c++ {
				lon := it.lon0 + it.spanLon*float64(c)/float64(cols)
				hem := "E"
				if lon < 0 {
					hem = "W"
					lon = -lon
				}
				sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" font-size="9" fill="%s">%.0f°%s</text>`, x+float64(c)*segW, y-7, html.EscapeString(pal.muted), lon, hem))
			}
		}
		if it.spanLat > 0 {
			for r := 0; r <= rows; r++ {
				lat := it.lat0 + it.spanLat*float64(rows-r)/float64(rows)
				hem := "N"
				if lat < 0 {
					hem = "S"
					lat = -lat
				}
				sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="end" font-size="9" fill="%s">%.0f°%s</text>`, x-6, y+float64(r)*segH+3, html.EscapeString(pal.muted), lat, hem))
			}
		}
	}

	if it.label != "" {
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="11.5" font-weight="600" fill="%s" stroke="%s" stroke-width="2.4" paint-order="stroke">%s</text>`, x+12, y+22, html.EscapeString(strokeCol), pal.bg, formatMathSVG(it.label)))
	}
	return sb.String()
}

func renderGeoLineGo(it geoItem, pal engPalette) string {
	if len(it.points) < 2 {
		return ""
	}
	col := it.stroke
	if col == "" {
		switch strings.ToLower(it.kind) {
		case "fault", "normal_fault", "reverse_fault", "thrust", "strike_slip":
			col = "#dc2626"
		case "anticline", "syncline":
			col = "#7c3aed"
		case "river":
			col = "#0284c7"
		case "contour":
			col = "#92400e"
		default:
			col = pal.ink
		}
	}
	sw := it.sw
	if sw <= 0 {
		sw = 2.0
	}
	cEsc := html.EscapeString(col)
	var sb strings.Builder

	pts := it.points
	// Main curve or polyline
	var pathD string
	if strings.ToLower(it.kind) == "unconformity" {
		// Build sinusoidal wavy path along segments
		var wb strings.Builder
		wb.WriteString(fmt.Sprintf("M %.1f %.1f", pts[0][0], pts[0][1]))
		for i := 0; i < len(pts)-1; i++ {
			x1, y1 := pts[i][0], pts[i][1]
			x2, y2 := pts[i+1][0], pts[i+1][1]
			dist := math.Hypot(x2-x1, y2-y1)
			steps := math.Max(4, math.Round(dist/7))
			nx, ny := -(y2-y1)/math.Max(1, dist), (x2-x1)/math.Max(1, dist)
			for s := 1; s <= int(steps); s++ {
				t := float64(s) / steps
				amp := 3.5 * math.Sin(float64(s)*math.Pi*0.85)
				px := x1 + (x2-x1)*t + nx*amp
				py := y1 + (y2-y1)*t + ny*amp
				wb.WriteString(fmt.Sprintf(" L %.1f %.1f", px, py))
			}
		}
		pathD = wb.String()
	} else {
		var pb strings.Builder
		pb.WriteString(fmt.Sprintf("M %.1f %.1f", pts[0][0], pts[0][1]))
		for i := 1; i < len(pts); i++ {
			pb.WriteString(fmt.Sprintf(" L %.1f %.1f", pts[i][0], pts[i][1]))
		}
		pathD = pb.String()
	}

	dash := ""
	if it.dashed || strings.ToLower(it.kind) == "inferred" {
		dash = ` stroke-dasharray="7,4"`
	}
	sb.WriteString(fmt.Sprintf(`<path d="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-linecap="round" stroke-linejoin="round"%s/>`, pathD, cEsc, sw, dash))

	// Decoration glyphs along segments
	sideSign := 1.0
	if strings.ToLower(it.side) == "left" {
		sideSign = -1.0
	}
	stepSpacing := 38.0
	for i := 0; i < len(pts)-1; i++ {
		x1, y1 := pts[i][0], pts[i][1]
		x2, y2 := pts[i+1][0], pts[i+1][1]
		dx, dy := x2-x1, y2-y1
		segLen := math.Hypot(dx, dy)
		if segLen < 12 {
			continue
		}
		ux, uy := dx/segLen, dy/segLen
		nx, ny := -uy*sideSign, ux*sideSign
		count := int(math.Floor(segLen / stepSpacing))
		if count < 1 {
			count = 1
		}
		for k := 1; k <= count; k++ {
			t := float64(k) / float64(count+1)
			mx, my := x1+dx*t, y1+dy*t
			switch strings.ToLower(it.kind) {
			case "normal_fault":
				sb.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5"/>`, mx, my, mx+nx*8, my+ny*8, cEsc))
				sb.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="2.2" fill="%s"/>`, mx+nx*8, my+ny*8, cEsc))
			case "reverse_fault", "thrust":
				pA := fmt.Sprintf("%.1f,%.1f", mx-ux*5, my-uy*5)
				pB := fmt.Sprintf("%.1f,%.1f", mx+ux*5, my+uy*5)
				pC := fmt.Sprintf("%.1f,%.1f", mx+nx*9, my+ny*9)
				fillT := cEsc
				if strings.ToLower(it.kind) == "thrust" {
					fillT = pal.bg
				}
				sb.WriteString(fmt.Sprintf(`<polygon points="%s %s %s" fill="%s" stroke="%s" stroke-width="1.2"/>`, pA, pB, pC, fillT, cEsc))
			case "anticline":
				sb.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, mx-nx*11, my-ny*11, mx+nx*11, my+ny*11, cEsc))
				sb.WriteString(drawArrowTipGo(mx+nx*12, my+ny*12, nx, ny, col, 1))
				sb.WriteString(drawArrowTipGo(mx-nx*12, my-ny*12, -nx, -ny, col, 1))
			case "syncline":
				sb.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, mx-nx*12, my-ny*12, mx-nx*2, my-ny*2, cEsc))
				sb.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, mx+nx*12, my+ny*12, mx+nx*2, my+ny*2, cEsc))
				sb.WriteString(drawArrowTipGo(mx+nx*2, my+ny*2, -nx, -ny, col, 1))
				sb.WriteString(drawArrowTipGo(mx-nx*2, my-ny*2, nx, ny, col, 1))
			case "strike_slip":
				senseSign := 1.0
				if strings.ToLower(it.sense) == "left" {
					senseSign = -1.0
				}
				sb.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, mx+nx*6-ux*10*senseSign, my+ny*6-uy*10*senseSign, mx+nx*6+ux*10*senseSign, my+ny*6+uy*10*senseSign, cEsc))
				sb.WriteString(drawArrowTipGo(mx+nx*6+ux*11*senseSign, my+ny*6+uy*11*senseSign, ux*senseSign, uy*senseSign, col, 1))
				sb.WriteString(fmt.Sprintf(`<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>`, mx-nx*6+ux*10*senseSign, my-ny*6+uy*10*senseSign, mx-nx*6-ux*10*senseSign, my-ny*6-uy*10*senseSign, cEsc))
				sb.WriteString(drawArrowTipGo(mx-nx*6-ux*11*senseSign, my-ny*6-uy*11*senseSign, -ux*senseSign, -uy*senseSign, col, 1))
			}
		}
	}

	if strings.ToLower(it.kind) == "section_line" {
		p0, pn := pts[0], pts[len(pts)-1]
		sb.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="3.2" fill="%s"/>`, p0[0], p0[1], cEsc))
		sb.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="3.2" fill="%s"/>`, pn[0], pn[1], cEsc))
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="13" font-weight="bold" fill="%s">A</text>`, p0[0]-12, p0[1]-6, cEsc))
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="13" font-weight="bold" fill="%s">A′</text>`, pn[0]+6, pn[1]-6, cEsc))
	}

	if it.label != "" {
		mid := pts[len(pts)/2]
		if len(pts) == 2 {
			mid = [2]float64{(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2}
		}
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" stroke="%s" stroke-width="3" paint-order="stroke" font-size="12" font-weight="600">%s</text>`, mid[0], mid[1]-9, cEsc, pal.bg, formatMathSVG(it.label)))
	}
	return sb.String()
}

func renderGeoMarkerGo(it geoItem, pal engPalette) string {
	x, y := it.x, it.y
	s := it.size
	if s <= 0 {
		s = 1.0
	}
	col := it.color
	if col == "" {
		switch strings.ToLower(it.kind) {
		case "volcano", "earthquake":
			col = "#dc2626"
		case "oil_well":
			col = "#16a34a"
		case "spring":
			col = "#0284c7"
		case "mine":
			col = "#b45309"
		default:
			col = pal.ink
		}
	}
	cEsc := html.EscapeString(col)
	var sb strings.Builder
	kind := strings.ToLower(it.kind)

	switch kind {
	case "strike_dip":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) rotate(%.1f) scale(%.2f)"><line x1="0" y1="-13" x2="0" y2="13" stroke="%s" stroke-width="2"/><line x1="0" y1="0" x2="9" y2="0" stroke="%s" stroke-width="2"/></g>`, x, y, it.strike, s, cEsc, cEsc))
		if it.dip > 0 {
			sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="11" fill="%s">%.0f°</text>`, x+11*s, y+4, cEsc, it.dip))
		}
	case "strike_vert":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) rotate(%.1f) scale(%.2f)"><line x1="0" y1="-13" x2="0" y2="13" stroke="%s" stroke-width="2"/><line x1="-6" y1="0" x2="6" y2="0" stroke="%s" stroke-width="2"/></g>`, x, y, it.strike, s, cEsc, cEsc))
	case "strike_horiz":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="0" r="8" fill="%s" stroke="%s" stroke-width="1.6"/><line x1="-8" y1="0" x2="8" y2="0" stroke="%s" stroke-width="1.5"/><line x1="0" y1="-8" x2="0" y2="8" stroke="%s" stroke-width="1.5"/></g>`, x, y, s, pal.bg, cEsc, cEsc, cEsc))
	case "overturned":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) rotate(%.1f) scale(%.2f)"><line x1="0" y1="-13" x2="0" y2="13" stroke="%s" stroke-width="2"/><path d="M0,0 C10,-6 12,7 4,6" fill="none" stroke="%s" stroke-width="1.8"/></g>`, x, y, it.strike, s, cEsc, cEsc))
	case "well":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="0" r="6.5" fill="%s" stroke="%s" stroke-width="1.6"/><circle cx="0" cy="0" r="2.2" fill="%s"/></g>`, x, y, s, pal.bg, cEsc, cEsc))
	case "oil_well":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="0" r="7" fill="%s" stroke="%s" stroke-width="1.6"/><circle cx="0" cy="0" r="3.6" fill="%s"/></g>`, x, y, s, pal.bg, cEsc, cEsc))
	case "dry_well":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="0" r="6" fill="%s" stroke="%s" stroke-width="1.5"/><line x1="-10" y1="0" x2="10" y2="0" stroke="%s" stroke-width="1.3"/><line x1="0" y1="-10" x2="0" y2="10" stroke="%s" stroke-width="1.3"/></g>`, x, y, s, pal.bg, cEsc, cEsc, cEsc))
	case "volcano":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><polygon points="0,-11 -10,8 10,8" fill="%s" stroke="%s" stroke-width="1.3"/><path d="M-3,-12 L0,-16 L3,-12" fill="none" stroke="#f59e0b" stroke-width="1.5"/></g>`, x, y, s, cEsc, pal.ink))
	case "earthquake":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="0" r="11" fill="none" stroke="%s" stroke-width="1.1" stroke-opacity="0.5"/><circle cx="0" cy="0" r="6.5" fill="none" stroke="%s" stroke-width="1.3" stroke-opacity="0.75"/><polygon points="%s" fill="%s" stroke="%s" stroke-width="0.8"/></g>`, x, y, s, cEsc, cEsc, drawStarPoints(0, 0, 5.5, 5), cEsc, pal.bg))
	case "beachball":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) rotate(%.1f) scale(%.2f)"><circle cx="0" cy="0" r="11" fill="%s" stroke="%s" stroke-width="1.4"/><path d="M0,-11 A11,11 0 0,1 11,0 L0,0 Z" fill="%s"/><path d="M0,11 A11,11 0 0,1 -11,0 L0,0 Z" fill="%s"/></g>`, x, y, it.strike, s, pal.bg, cEsc, cEsc, cEsc))
	case "mine":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><line x1="-8" y1="8" x2="8" y2="-8" stroke="%s" stroke-width="2"/><line x1="-8" y1="-8" x2="8" y2="8" stroke="%s" stroke-width="2"/><line x1="3" y1="-10" x2="10" y2="-3" stroke="%s" stroke-width="2.2"/><line x1="-10" y1="-3" x2="-3" y2="-10" stroke="%s" stroke-width="2.2"/></g>`, x, y, s, cEsc, cEsc, cEsc, cEsc))
	case "fossil":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="0" r="8" fill="%s" stroke="%s" stroke-width="1.4"/><path d="M0,0 m-2,0 a2,2 0 1,1 4,0 a3.5,3.5 0 1,1 -7,0 a5,5 0 1,1 9.5,0" fill="none" stroke="%s" stroke-width="1.2"/></g>`, x, y, s, pal.bg, cEsc, cEsc))
	case "sample":
		sb.WriteString(fmt.Sprintf(`<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1.2"/>`, x, y-7*s, x+7*s, y, x, y+7*s, x-7*s, y, cEsc, pal.ink))
	case "spring":
		sb.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f) scale(%.2f)"><circle cx="0" cy="2" r="4.5" fill="none" stroke="%s" stroke-width="1.6"/><path d="M0,-2.5 Q5,-10 0,-13" fill="none" stroke="%s" stroke-width="1.5"/></g>`, x, y, s, cEsc, cEsc))
	default:
		sb.WriteString(fmt.Sprintf(`<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1.6"/><circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>`, x, y, 6*s, pal.bg, cEsc, x, y, 2.5*s, cEsc))
	}

	if it.label != "" {
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="12" fill="%s" stroke="%s" stroke-width="2.5" paint-order="stroke">%s</text>`, x+10*s, y-8*s, cEsc, pal.bg, formatMathSVG(it.label)))
	}
	return sb.String()
}

func renderGeologySVG(code, theme string) (string, error) {
	pal := getEngPalette(theme)
	var title, caption, customBg string
	canvasW, canvasH := 680.0, 420.0
	hasCanvas := false
	var items []geoItem
	seq := 1

	for _, rawLine := range strings.Split(strings.ReplaceAll(code, "\r", ""), "\n") {
		tr := strings.TrimSpace(rawLine)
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
		mc := reGeoCmd.FindStringSubmatch(core)
		if mc == nil {
			continue
		}
		cmd := strings.ToLower(mc[1])
		rest := strings.TrimSpace(mc[2])
		if cmd == "canvas" || cmd == "size" {
			flds := strings.Fields(rest)
			if len(flds) >= 2 {
				if vw, err := strconv.ParseFloat(flds[0], 64); err == nil && vw >= 200 {
					canvasW = vw
				}
				if vh, err := strconv.ParseFloat(flds[1], 64); err == nil && vh >= 150 {
					canvasH = vh
				}
				hasCanvas = true
			}
			if bgFlag := drawStrFlag(flags, "bg", ""); bgFlag != "" {
				customBg = bgFlag
			}
			continue
		}

		it := geoItem{
			id:        fmt.Sprintf("g_%d", seq),
			cmd:       cmd,
			label:     label,
			litho:     drawStrFlag(flags, "litho", ""),
			color:     drawStrFlag(flags, "color", ""),
			stroke:    drawStrFlag(flags, "stroke", ""),
			sw:        drawNumFlag(flags, "sw", 2.0),
			opacity:   math.Min(1, math.Max(0.05, drawNumFlag(flags, "opacity", 0.92))),
			dashed:    drawHasFlag(flags, "dashed"),
			graticule: !drawHasFlag(flags, "no_graticule"),
			strike:    drawNumFlag(flags, "strike", 0),
			dip:       drawNumFlag(flags, "dip", 0),
			sense:     drawStrFlag(flags, "sense", "right"),
			side:      drawStrFlag(flags, "side", "right"),
			size:      math.Max(0.4, drawNumFlag(flags, "size", 1.0)),
			fs:        math.Max(9, drawNumFlag(flags, "fs", 13)),
			bold:      drawHasFlag(flags, "bold"),
			lat0:      drawNumFlag(flags, "lat0", 15),
			lon0:      drawNumFlag(flags, "lon0", 70),
			spanLat:   drawNumFlag(flags, "span_lat", 40),
			spanLon:   drawNumFlag(flags, "span_lon", 65),
			itemsRaw:  drawStrFlag(flags, "items", ""),
		}
		seq++

		switch cmd {
		case "map_base":
			if sm := reGeoSub.FindStringSubmatch(rest); sm != nil {
				it.kind = sm[1]
				if pm := reGeoPair.FindStringSubmatch(strings.TrimSpace(sm[2])); pm != nil {
					it.x, _ = strconv.ParseFloat(pm[1], 64)
					it.y, _ = strconv.ParseFloat(pm[2], 64)
					flds := strings.Fields(strings.TrimSpace(pm[3]))
					it.w, it.h = 380, 260
					if len(flds) >= 1 {
						if v, err := strconv.ParseFloat(flds[0], 64); err == nil && v > 10 {
							it.w = v
						}
					}
					if len(flds) >= 2 {
						if v, err := strconv.ParseFloat(flds[1], 64); err == nil && v > 10 {
							it.h = v
						}
					}
					items = append(items, it)
				}
			}
		case "map_image", "strata_rect", "legend":
			if pm := reGeoPair.FindStringSubmatch(rest); pm != nil {
				it.x, _ = strconv.ParseFloat(pm[1], 64)
				it.y, _ = strconv.ParseFloat(pm[2], 64)
				flds := strings.Fields(strings.TrimSpace(pm[3]))
				it.w, it.h = 160, 60
				if cmd == "legend" {
					it.w, it.h = 148, 128
				} else if cmd == "map_image" {
					it.w, it.h = 340, 240
				}
				if len(flds) >= 1 {
					if v, err := strconv.ParseFloat(flds[0], 64); err == nil && v > 5 {
						it.w = v
					}
				}
				if len(flds) >= 2 {
					if v, err := strconv.ParseFloat(flds[1], 64); err == nil && v > 5 {
						it.h = v
					}
				}
				items = append(items, it)
			}
		case "map_poly":
			for _, pm := range reGeoPairs.FindAllStringSubmatch(rest, -1) {
				px, _ := strconv.ParseFloat(pm[1], 64)
				py, _ := strconv.ParseFloat(pm[2], 64)
				it.points = append(it.points, [2]float64{px, py})
			}
			if len(it.points) >= 3 {
				it.x, it.y = it.points[0][0], it.points[0][1]
				items = append(items, it)
			}
		case "geoline":
			if sm := reGeoSub.FindStringSubmatch(rest); sm != nil {
				it.kind = sm[1]
				for _, pm := range reGeoPairs.FindAllStringSubmatch(sm[2], -1) {
					px, _ := strconv.ParseFloat(pm[1], 64)
					py, _ := strconv.ParseFloat(pm[2], 64)
					it.points = append(it.points, [2]float64{px, py})
				}
				if len(it.points) >= 2 {
					it.x, it.y = it.points[0][0], it.points[0][1]
					items = append(items, it)
				}
			}
		case "map_marker":
			if sm := reGeoSub.FindStringSubmatch(rest); sm != nil {
				it.kind = sm[1]
				if pm := reGeoPair.FindStringSubmatch(strings.TrimSpace(sm[2])); pm != nil {
					it.x, _ = strconv.ParseFloat(pm[1], 64)
					it.y, _ = strconv.ParseFloat(pm[2], 64)
					items = append(items, it)
				}
			}
		case "compass", "scalebar", "label":
			if pm := reGeoPair.FindStringSubmatch(rest); pm != nil {
				it.x, _ = strconv.ParseFloat(pm[1], 64)
				it.y, _ = strconv.ParseFloat(pm[2], 64)
				it.r = 20
				it.w = 90
				flds := strings.Fields(strings.TrimSpace(pm[3]))
				if len(flds) >= 1 {
					if v, err := strconv.ParseFloat(flds[0], 64); err == nil && v > 4 {
						it.r = v
						it.w = v
					}
				}
				items = append(items, it)
			}
		}
	}

	if len(items) == 0 && !hasCanvas {
		return "", fmt.Errorf("未识别到地质学绘图语句")
	}

	var defs strings.Builder
	var elems strings.Builder
	patIdx := 0

	resolveFill := func(litho, color, stroke string) string {
		fillBase := color
		if fillBase == "" {
			fillBase = geoLithoDefaultColor(litho)
		}
		if litho == "" || strings.EqualFold(litho, "none") || strings.EqualFold(litho, "solid") {
			return html.EscapeString(fillBase)
		}
		sc := stroke
		if sc == "" {
			sc = pal.ink
		}
		patId := fmt.Sprintf("geo_pat_%d", patIdx)
		patIdx++
		patSVG, _, _ := geoBuildLithoPattern(patId, litho, fillBase, sc)
		if patSVG != "" {
			defs.WriteString(patSVG)
			return "url(#" + patId + ")"
		}
		return html.EscapeString(fillBase)
	}

	for idx, it := range items {
		switch it.cmd {
		case "map_base":
			elems.WriteString(renderGeoBasemapGo(it, pal, fmt.Sprintf("geo_clip_%d", idx)))
		case "map_image":
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<image x="%.1f" y="%.1f" width="%.1f" height="%.1f" href="%s" preserveAspectRatio="none" opacity="%.2f"/>`,
					it.x, it.y, it.w, it.h, html.EscapeString(it.label), it.opacity))
				elems.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="1"/>`,
					it.x, it.y, it.w, it.h, pal.muted))
			}
		case "strata_rect":
			sc := it.stroke
			if sc == "" {
				sc = pal.ink
			}
			fillRef := resolveFill(it.litho, it.color, sc)
			elems.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" fill-opacity="%.2f" stroke="%s" stroke-width="1.3"/>`,
				it.x, it.y, it.w, it.h, fillRef, it.opacity, html.EscapeString(sc)))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" stroke="%s" stroke-width="2.6" paint-order="stroke" font-size="12" font-weight="600">%s</text>`,
					it.x+it.w/2, it.y+it.h/2, html.EscapeString(sc), pal.bg, formatMathSVG(it.label)))
			}
		case "map_poly":
			sc := it.stroke
			if sc == "" {
				sc = pal.ink
			}
			fillRef := resolveFill(it.litho, it.color, sc)
			var ptsStr []string
			var cx, cy float64
			for _, p := range it.points {
				ptsStr = append(ptsStr, fmt.Sprintf("%.1f,%.1f", p[0], p[1]))
				cx += p[0]
				cy += p[1]
			}
			cx /= float64(len(it.points))
			cy /= float64(len(it.points))
			elems.WriteString(fmt.Sprintf(`<polygon points="%s" fill="%s" fill-opacity="%.2f" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"/>`,
				strings.Join(ptsStr, " "), fillRef, it.opacity, html.EscapeString(sc), it.sw))
			if it.label != "" {
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" dominant-baseline="central" fill="%s" stroke="%s" stroke-width="2.8" paint-order="stroke" font-size="12.5" font-weight="600">%s</text>`,
					cx, cy, html.EscapeString(sc), pal.bg, formatMathSVG(it.label)))
			}
		case "geoline":
			elems.WriteString(renderGeoLineGo(it, pal))
		case "map_marker":
			elems.WriteString(renderGeoMarkerGo(it, pal))
		case "compass":
			r := it.r
			cx, cy := it.x, it.y
			elems.WriteString(fmt.Sprintf(`<g transform="translate(%.1f,%.1f)"><circle cx="0" cy="0" r="%.1f" fill="%s" fill-opacity="0.88" stroke="%s" stroke-width="1"/><polygon points="0,%.1f %.1f,%.1f 0,%.1f" fill="%s"/><polygon points="0,%.1f %.1f,%.1f 0,%.1f" fill="%s" stroke="%s" stroke-width="0.9"/><text x="0" y="%.1f" text-anchor="middle" font-size="11" font-weight="bold" fill="%s">%s</text></g>`,
				cx, cy, r*0.95, pal.bg, pal.muted, -r*0.78, -r*0.28, r*0.52, r*0.22, pal.ink, -r*0.78, r*0.28, r*0.52, r*0.22, pal.bg, pal.ink, -r-3, pal.ink, formatMathSVG(firstNonEmptyGeo(it.label, "N"))))
		case "scalebar":
			x, y, w := it.x, it.y, it.w
			segs := 4
			swSeg := w / float64(segs)
			for i := 0; i < segs; i++ {
				fc := pal.bg
				if i%2 == 0 {
					fc = pal.ink
				}
				elems.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="6" fill="%s" stroke="%s" stroke-width="0.9"/>`, x+float64(i)*swSeg, y, swSeg, fc, pal.ink))
			}
			elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="10" fill="%s">0</text>`, x, y-3, pal.muted))
			elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="end" font-size="10.5" font-weight="600" fill="%s">%s</text>`, x+w, y-3, pal.ink, formatMathSVG(firstNonEmptyGeo(it.label, "50 km"))))
		case "legend":
			entries := parseGeoLegendEntries(it.itemsRaw)
			boxH := it.h
			if boxH < float64(len(entries))*22+30 {
				boxH = float64(len(entries))*22 + 30
			}
			elems.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="6" fill="%s" fill-opacity="0.92" stroke="%s" stroke-width="1.1"/>`,
				it.x, it.y, it.w, boxH, pal.boxBg, pal.muted))
			elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" font-size="12" font-weight="bold" fill="%s">%s</text>`,
				it.x+10, it.y+18, pal.ink, formatMathSVG(firstNonEmptyGeo(it.label, "图例 Legend"))))
			for i, en := range entries {
				ey := it.y + 34 + float64(i)*22
				col := en.col
				if col == "" {
					col = geoLithoDefaultColor(en.kind)
				}
				if strings.Contains(en.kind, "fault") || en.kind == "anticline" || en.kind == "syncline" || en.kind == "unconformity" || en.kind == "contact" {
					lItem := geoItem{kind: en.kind, stroke: col, sw: 1.8, side: "right", sense: "right", points: [][2]float64{{it.x + 10, ey}, {it.x + 42, ey}}}
					elems.WriteString(renderGeoLineGo(lItem, pal))
				} else if en.kind == "volcano" || en.kind == "earthquake" || en.kind == "well" || en.kind == "oil_well" || en.kind == "strike_dip" || en.kind == "mine" || en.kind == "beachball" {
					mItem := geoItem{kind: en.kind, x: it.x + 25, y: ey, color: col, size: 0.68, strike: 25, dip: 0}
					elems.WriteString(renderGeoMarkerGo(mItem, pal))
				} else {
					fillRef := resolveFill(en.kind, col, pal.ink)
					elems.WriteString(fmt.Sprintf(`<rect x="%.1f" y="%.1f" width="28" height="14" fill="%s" stroke="%s" stroke-width="0.9"/>`, it.x+11, ey-7, fillRef, pal.ink))
				}
				elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" dominant-baseline="central" font-size="11.5" fill="%s">%s</text>`, it.x+48, ey, pal.ink, formatMathSVG(en.name)))
			}
		case "label":
			col := firstNonEmptyGeo(it.color, pal.ink)
			fw := "normal"
			if it.bold {
				fw = "bold"
			}
			elems.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" fill="%s" stroke="%s" stroke-width="2.5" paint-order="stroke" font-size="%.1f" font-weight="%s">%s</text>`,
				it.x, it.y, html.EscapeString(col), pal.bg, it.fs, fw, formatMathSVG(it.label)))
		}
	}

	bg := pal.bg
	if customBg != "" {
		bg = customBg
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
	if defs.Len() > 0 {
		out.WriteString(`<defs>` + defs.String() + `</defs>`)
	}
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

type geoLegendEntry struct {
	name string
	kind string
	col  string
}

func parseGeoLegendEntries(raw string) []geoLegendEntry {
	if strings.TrimSpace(raw) == "" {
		return []geoLegendEntry{
			{name: "砂岩", kind: "sandstone", col: "#fde68a"},
			{name: "灰岩", kind: "limestone", col: "#bae6fd"},
			{name: "断层", kind: "normal_fault", col: "#dc2626"},
		}
	}
	var out []geoLegendEntry
	for _, part := range strings.Split(raw, ";") {
		p := strings.TrimSpace(part)
		if p == "" {
			continue
		}
		segs := strings.Split(p, ":")
		if len(segs) >= 2 {
			en := geoLegendEntry{name: strings.TrimSpace(segs[0]), kind: strings.TrimSpace(segs[1])}
			if len(segs) >= 3 {
				en.col = strings.TrimSpace(segs[2])
			}
			out = append(out, en)
		}
	}
	return out
}

func firstNonEmptyGeo(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return a
	}
	return b
}
