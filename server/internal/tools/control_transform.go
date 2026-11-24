package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"logos-server/internal/config"
)

type ControlTransformTool struct {
	cfg *config.Config
}

func NewControlTransformTool(cfg *config.Config) *ControlTransformTool {
	return &ControlTransformTool{cfg: cfg}
}

func (t *ControlTransformTool) ID() string   { return "control_diagram_transform" }
func (t *ControlTransformTool) Name() string { return "Control Block & SFG Transform / Simplify" }
func (t *ControlTransformTool) ZhName() string {
	return "控制方框图 / 信号流图互转与梅森公式化简"
}
func (t *ControlTransformTool) Category() string { return "diagram" }
func (t *ControlTransformTool) Description() string {
	return "将控制学方框图 (block) 与信号流图 (sfg) 互相等价转换，并支持对任意单回路/多回路控制系统应用方框图化简及梅森增益公式 (Mason's Gain Formula) 自动枚举所有前向通路 P_k、独立回路 L_i、互不接触回路集，推导特征式 Δ 与等效闭环传递函数 T(s)。"
}

func (t *ControlTransformTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"mode": map[string]any{
				"type": "string",
				"enum": []string{
					"block_to_sfg",
					"sfg_to_block",
					"simplify_block",
					"simplify_sfg",
				},
				"description": "操作模式：block_to_sfg(方框图转信号流图)、sfg_to_block(信号流图转控制方框图)、simplify_block(方框图等价化简+梅森公式)、simplify_sfg(信号流图等价化简+梅森公式)",
			},
			"code": map[string]any{
				"type":        "string",
				"description": "源控制方框图 (block) 或信号流图 (sfg) 源码",
			},
			"theme": map[string]any{
				"type":        "string",
				"enum":        []string{"light", "dark"},
				"default":     "light",
				"description": "输出 SVG 渲染主题",
			},
		},
		"required": []string{"mode", "code"},
	}
}

type controlTransformParams struct {
	Mode  string `json:"mode"`
	Code  string `json:"code"`
	Theme string `json:"theme"`
}

func (t *ControlTransformTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	started := time.Now()
	var p controlTransformParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("参数解析失败: %w", err)
	}
	mode := strings.TrimSpace(strings.ToLower(p.Mode))
	code := strings.TrimSpace(p.Code)
	if code == "" {
		return nil, fmt.Errorf("必须提供源绘图源码 code")
	}
	theme := strings.TrimSpace(strings.ToLower(p.Theme))
	if theme != "dark" {
		theme = "light"
	}

	var (
		srcEngine string
		dstEngine string
		outCode   string
		steps     []string
		simpRes   *ctrlSimplificationResult
	)

	switch mode {
	case "block_to_sfg":
		srcEngine = "block"
		dstEngine = "sfg"
		conv, st := convertBlockToSFGGo(code)
		outCode = conv
		steps = st
	case "sfg_to_block":
		srcEngine = "sfg"
		dstEngine = "block"
		conv, st := convertSFGToBlockGo(code)
		outCode = conv
		steps = st
	case "simplify_block":
		srcEngine = "block"
		dstEngine = "block"
		sr := simplifyControlDiagramGo("block", code)
		simpRes = &sr
		outCode = sr.SimplifiedCode
		steps = sr.Steps
	case "simplify_sfg":
		srcEngine = "sfg"
		dstEngine = "sfg"
		sr := simplifyControlDiagramGo("sfg", code)
		simpRes = &sr
		outCode = sr.SimplifiedCode
		steps = sr.Steps
	default:
		return nil, fmt.Errorf("不支持的转换/化简模式: %s（支持 block_to_sfg / sfg_to_block / simplify_block / simplify_sfg）", p.Mode)
	}

	svg, err := RenderEngineeringSVG(dstEngine, outCode, theme)
	if err != nil {
		return nil, err
	}

	var md strings.Builder
	if simpRes != nil {
		md.WriteString(fmt.Sprintf("**等效闭环传递函数**\n\n$$%s$$\n\n", simpRes.LaTeX))
		for _, s := range simpRes.Steps {
			md.WriteString(fmt.Sprintf("- %s\n", s))
		}
		md.WriteString(fmt.Sprintf("\n```%s\n%s\n```", dstEngine, outCode))
	} else {
		for _, s := range steps {
			md.WriteString(fmt.Sprintf("- %s\n", s))
		}
		md.WriteString(fmt.Sprintf("\n```%s\n%s\n```", dstEngine, outCode))
	}

	data := map[string]any{
		"mode":          mode,
		"source_engine": srcEngine,
		"target_engine": dstEngine,
		"code":          outCode,
		"svg":           svg,
		"steps":         steps,
	}
	if simpRes != nil {
		data["transfer_function"] = simpRes.TransferFunction
		data["latex"] = simpRes.LaTeX
		data["delta"] = simpRes.Delta
		data["numerator"] = simpRes.Numerator
		data["forward_paths"] = simpRes.ForwardPaths
		data["loops"] = simpRes.Loops
		data["non_touching"] = simpRes.NonTouchingPairs
		data["sfg_code"] = simpRes.SFGCode
		data["block_code"] = simpRes.BlockCode
		data["simplified_code"] = simpRes.SimplifiedCode
	}

	return &Result{
		OK:              true,
		ToolID:          t.ID(),
		Summary:         fmt.Sprintf("控制图 %s 执行完成", mode),
		MarkdownSnippet: md.String(),
		Artifacts: []Artifact{
			{
				Type:     "svg",
				Title:    fmt.Sprintf("控制图转换结果 (%s)", dstEngine),
				MimeType: "image/svg+xml",
				Content:  svg,
			},
		},
		Data:       data,
		DurationMs: time.Since(started).Milliseconds(),
	}, nil
}

// ---------- Algebraic gain manipulation ----------

func ctrlCleanGain(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" || s == "+" {
		return "1"
	}
	return s
}

func ctrlHasTopAddSub(expr string) bool {
	depth := 0
	for i := 0; i < len(expr); i++ {
		c := expr[i]
		switch c {
		case '(', '{', '[':
			depth++
		case ')', '}', ']':
			if depth > 0 {
				depth--
			}
		default:
			if depth == 0 && (c == '+' || (c == '-' && i > 0)) {
				return true
			}
		}
	}
	return false
}

func ctrlUnwrapParens(expr string) string {
	s := strings.TrimSpace(expr)
	if len(s) < 2 || s[0] != '(' || s[len(s)-1] != ')' {
		return s
	}
	depth := 0
	for i := 0; i < len(s); i++ {
		if s[i] == '(' {
			depth++
		} else if s[i] == ')' {
			depth--
		}
		if depth == 0 && i < len(s)-1 {
			return s
		}
	}
	return strings.TrimSpace(s[1 : len(s)-1])
}

func ctrlNegateGain(raw string) string {
	s := ctrlCleanGain(raw)
	if s == "0" {
		return "0"
	}
	if s == "1" {
		return "-1"
	}
	if s == "-1" {
		return "1"
	}
	if strings.HasPrefix(s, "-") {
		inner := strings.TrimSpace(s[1:])
		if !ctrlHasTopAddSub(inner) {
			return inner
		}
		return ctrlUnwrapParens(inner)
	}
	if ctrlHasTopAddSub(s) {
		return "-(" + s + ")"
	}
	return "-" + s
}

func ctrlMultiplyGains(aRaw, bRaw string) string {
	a, b := ctrlCleanGain(aRaw), ctrlCleanGain(bRaw)
	if a == "0" || b == "0" {
		return "0"
	}
	if a == "1" {
		return b
	}
	if b == "1" {
		return a
	}
	neg := false
	if strings.HasPrefix(a, "-") {
		neg = !neg
		a = ctrlUnwrapParens(strings.TrimSpace(a[1:]))
	}
	if strings.HasPrefix(b, "-") {
		neg = !neg
		b = ctrlUnwrapParens(strings.TrimSpace(b[1:]))
	}
	wrap := func(x string) string {
		if ctrlHasTopAddSub(x) {
			return "(" + x + ")"
		}
		return x
	}
	core := ""
	switch {
	case a == "1":
		core = b
	case b == "1":
		core = a
	default:
		core = wrap(a) + " " + wrap(b)
	}
	if !neg {
		return core
	}
	if ctrlHasTopAddSub(core) {
		return "-(" + core + ")"
	}
	return "-" + core
}

func ctrlAddGains(terms []string) string {
	var kept []string
	for _, raw := range terms {
		t := ctrlCleanGain(raw)
		if t == "0" {
			continue
		}
		inv := ctrlNegateGain(t)
		matched := -1
		for i, k := range kept {
			if k == inv {
				matched = i
				break
			}
		}
		if matched >= 0 {
			kept = append(kept[:matched], kept[matched+1:]...)
		} else {
			kept = append(kept, t)
		}
	}
	if len(kept) == 0 {
		return "0"
	}
	var pos, neg []string
	for _, k := range kept {
		if strings.HasPrefix(k, "-") {
			neg = append(neg, k)
		} else {
			pos = append(pos, k)
		}
	}
	ordered := append(pos, neg...)
	res := ordered[0]
	for i := 1; i < len(ordered); i++ {
		if strings.HasPrefix(ordered[i], "-") {
			res += " - " + strings.TrimSpace(ordered[i][1:])
		} else {
			res += " + " + ordered[i]
		}
	}
	return res
}

// ---------- Parsers for conversion & simplification ----------

type ctrlSFGDoc struct {
	title   string
	caption string
	nodes   []string
	edges   []sfgEdge
}

func parseSFGDataGo(code string) ctrlSFGDoc {
	var doc ctrlSFGDoc
	seen := map[string]bool{}
	addNode := func(n string) {
		t := strings.TrimSpace(n)
		if t != "" && !seen[t] {
			seen[t] = true
			doc.nodes = append(doc.nodes, t)
		}
	}
	for _, raw := range strings.Split(strings.ReplaceAll(code, "\r", ""), "\n") {
		line := strings.TrimSpace(raw)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "//") {
			continue
		}
		low := strings.ToLower(line)
		if strings.HasPrefix(low, "title:") {
			doc.title = strings.TrimSpace(line[6:])
			continue
		}
		if strings.HasPrefix(low, "caption:") {
			doc.caption = strings.TrimSpace(line[8:])
			continue
		}
		if strings.HasPrefix(low, "nodes:") {
			for _, part := range strings.FieldsFunc(line[6:], func(r rune) bool { return r == ',' || r == ';' }) {
				addNode(part)
			}
			continue
		}
		if !strings.Contains(line, "->") {
			continue
		}
		side := "auto"
		if p := strings.Index(line, "|"); p >= 0 {
			sv := strings.ToLower(strings.TrimSpace(line[p+1:]))
			if sv == "top" || sv == "bottom" || sv == "line" {
				side = sv
			}
			line = strings.TrimSpace(line[:p])
		}
		lbl := "1"
		if c := strings.Index(line, ":"); c >= 0 {
			lbl = strings.TrimSpace(line[c+1:])
			line = strings.TrimSpace(line[:c])
		}
		pts := strings.SplitN(line, "->", 2)
		if len(pts) != 2 {
			continue
		}
		u, v := strings.TrimSpace(pts[0]), strings.TrimSpace(pts[1])
		addNode(u)
		addNode(v)
		doc.edges = append(doc.edges, sfgEdge{from: u, to: v, label: lbl, side: side})
	}
	return doc
}

type ctrlBlockDoc struct {
	title   string
	caption string
	nodes   []blkNode
	conns   []blkConn
}

func parseBlockDataGo(code string) ctrlBlockDoc {
	var doc ctrlBlockDoc
	nodeMap := map[string]*blkNode{}
	autoCol := 0.0
	ensure := func(id, kind, label string, col, row float64) {
		if _, ok := nodeMap[id]; !ok {
			n := &blkNode{id: id, kind: kind, label: label, col: col, row: row}
			nodeMap[id] = n
			doc.nodes = append(doc.nodes, *n)
		}
	}
	for _, raw := range strings.Split(strings.ReplaceAll(code, "\r", ""), "\n") {
		line := strings.TrimSpace(raw)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "//") {
			continue
		}
		low := strings.ToLower(line)
		if strings.HasPrefix(low, "title:") {
			doc.title = strings.TrimSpace(line[6:])
			continue
		}
		if strings.HasPrefix(low, "caption:") {
			doc.caption = strings.TrimSpace(line[8:])
			continue
		}
		if !strings.Contains(line, "->") && strings.Contains(line, ":") {
			idx := strings.Index(line, ":")
			id := strings.TrimSpace(line[:idx])
			spec := strings.TrimSpace(line[idx+1:])
			col, row := autoCol, 0.0
			if at := strings.Index(spec, "@("); at >= 0 {
				if closeIdx := strings.Index(spec[at:], ")"); closeIdx > 0 {
					pair := strings.Split(spec[at+2:at+closeIdx], ",")
					if len(pair) == 2 {
						if c, e1 := strconv.ParseFloat(strings.TrimSpace(pair[0]), 64); e1 == nil {
							col = c
						}
						if r, e2 := strconv.ParseFloat(strings.TrimSpace(pair[1]), 64); e2 == nil {
							row = r
						}
					}
					spec = strings.TrimSpace(spec[:at])
				}
			}
			parts := strings.Fields(spec)
			kind := "box"
			lbl := id
			if len(parts) > 0 {
				switch strings.ToLower(parts[0]) {
				case "box", "sum", "io", "dot":
					kind = strings.ToLower(parts[0])
					if len(parts) > 1 {
						lbl = strings.Join(parts[1:], " ")
					} else if kind == "sum" {
						lbl = "+"
					} else if kind == "dot" {
						lbl = ""
					}
				default:
					lbl = spec
				}
			}
			ensure(id, kind, lbl, col, row)
			autoCol += 1
			continue
		}
		if strings.Contains(line, "->") {
			sign := "+"
			if p := strings.Index(line, "|"); p >= 0 {
				if strings.TrimSpace(line[p+1:]) == "-" {
					sign = "-"
				}
				line = strings.TrimSpace(line[:p])
			}
			lbl := ""
			if c := strings.Index(line, ":"); c >= 0 {
				lbl = strings.TrimSpace(line[c+1:])
				line = strings.TrimSpace(line[:c])
			}
			pts := strings.SplitN(line, "->", 2)
			if len(pts) != 2 {
				continue
			}
			fromID, toID := strings.TrimSpace(pts[0]), strings.TrimSpace(pts[1])
			if _, ok := nodeMap[fromID]; !ok {
				ensure(fromID, "box", fromID, autoCol, 0)
				autoCol++
			}
			if _, ok := nodeMap[toID]; !ok {
				ensure(toID, "box", toID, autoCol, 0)
				autoCol++
			}
			doc.conns = append(doc.conns, blkConn{from: fromID, to: toID, label: lbl, sign: sign})
		}
	}
	return doc
}

func sanitizeCtrlIDGo(raw string) string {
	reParen := regexp.MustCompile(`\([^)]*\)`)
	s := reParen.ReplaceAllString(strings.TrimSpace(raw), "")
	reBad := regexp.MustCompile(`[^a-zA-Z0-9_]+`)
	s = reBad.ReplaceAllString(s, "_")
	s = strings.Trim(s, "_")
	if s == "" {
		return "n"
	}
	return s
}

func uniqueNameGo(base string, used map[string]bool) string {
	c := base
	k := 1
	for used[c] {
		c = fmt.Sprintf("%s_%d", base, k)
		k++
	}
	used[c] = true
	return c
}

func convertBlockToSFGGo(code string) (string, []string) {
	doc := parseBlockDataGo(code)
	var steps []string
	if len(doc.nodes) == 0 {
		return "nodes: R(s), Y(s)\nR(s) -> Y(s): 1", []string{"源方框图为空，已生成默认单位传输信号流图"}
	}

	nodeByID := map[string]blkNode{}
	inEdges := map[string][]blkConn{}
	outEdges := map[string][]blkConn{}
	for _, n := range doc.nodes {
		nodeByID[n.id] = n
	}
	for _, c := range doc.conns {
		inEdges[c.to] = append(inEdges[c.to], c)
		outEdges[c.from] = append(outEdges[c.from], c)
	}

	sorted := append([]blkNode{}, doc.nodes...)
	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].col != sorted[j].col {
			return sorted[i].col < sorted[j].col
		}
		return sorted[i].row < sorted[j].row
	})

	used := map[string]bool{}
	sigByBlk := map[string]string{}
	seqIdx := 1
	for _, n := range sorted {
		if n.kind == "box" {
			continue
		}
		pref := ""
		if n.kind == "io" {
			pref = strings.TrimSpace(n.label)
			if pref == "" {
				pref = n.id
			}
		} else {
			cl := strings.TrimSpace(n.label)
			if cl != "" && cl != "+" && cl != "-" && cl != "•" {
				pref = cl
			} else {
				pref = fmt.Sprintf("x_%d", seqIdx)
				seqIdx++
			}
		}
		sigByBlk[n.id] = uniqueNameGo(pref, used)
	}

	boxOutSig := map[string]string{}
	for _, n := range sorted {
		if n.kind != "box" {
			continue
		}
		ins := inEdges[n.id]
		outs := outEdges[n.id]
		if len(ins) == 1 && len(outs) == 1 {
			if target, ok := nodeByID[outs[0].to]; ok && target.kind != "box" {
				continue
			}
		}
		boxOutSig[n.id] = uniqueNameGo(fmt.Sprintf("x_%d", seqIdx), used)
		seqIdx++
	}

	var ordered []string
	seenOrder := map[string]bool{}
	pushSig := func(s string) {
		if !seenOrder[s] {
			seenOrder[s] = true
			ordered = append(ordered, s)
		}
	}
	for _, n := range sorted {
		if n.kind != "box" {
			pushSig(sigByBlk[n.id])
		} else if s, ok := boxOutSig[n.id]; ok {
			pushSig(s)
		}
	}

	connGain := func(c blkConn) string {
		b := ctrlCleanGain(c.label)
		if c.sign == "-" {
			return ctrlNegateGain(b)
		}
		return b
	}

	type rawEdge struct{ from, to, gain string }
	var edges []rawEdge

	resolveSig := func(blkID string) string {
		if s, ok := sigByBlk[blkID]; ok {
			return s
		}
		if s, ok := boxOutSig[blkID]; ok {
			return s
		}
		return blkID
	}

	for _, n := range sorted {
		if n.kind == "box" {
			ins := inEdges[n.id]
			outs := outEdges[n.id]
			bg := ctrlCleanGain(n.label)
			if bg == "1" && n.id != "" && n.label == "" {
				bg = n.id
			}
			if mid, ok := boxOutSig[n.id]; ok {
				for _, ic := range ins {
					edges = append(edges, rawEdge{resolveSig(ic.from), mid, ctrlMultiplyGains(connGain(ic), bg)})
				}
				for _, oc := range outs {
					edges = append(edges, rawEdge{mid, resolveSig(oc.to), connGain(oc)})
				}
			} else if len(ins) == 1 && len(outs) == 1 {
				fs := resolveSig(ins[0].from)
				ts := resolveSig(outs[0].to)
				comb := ctrlMultiplyGains(ctrlMultiplyGains(connGain(ins[0]), bg), connGain(outs[0]))
				edges = append(edges, rawEdge{fs, ts, comb})
				steps = append(steps, fmt.Sprintf("传递方框 %s 化为支路增益 (%s → %s: %s)", bg, fs, ts, comb))
			} else {
				inp := uniqueNameGo(fmt.Sprintf("u_%d", seqIdx), used)
				seqIdx++
				outp := uniqueNameGo(fmt.Sprintf("v_%d", seqIdx), used)
				seqIdx++
				pushSig(inp)
				pushSig(outp)
				edges = append(edges, rawEdge{inp, outp, bg})
			}
		} else {
			fs := sigByBlk[n.id]
			for _, oc := range outEdges[n.id] {
				t, ok := nodeByID[oc.to]
				if !ok || t.kind == "box" {
					continue
				}
				edges = append(edges, rawEdge{fs, sigByBlk[t.id], connGain(oc)})
			}
		}
	}

	nodePos := map[string]int{}
	for i, s := range ordered {
		nodePos[s] = i
	}
	fbCount, ffCount := 0, 0
	var outLines []string
	if doc.title != "" {
		outLines = append(outLines, "title: "+doc.title)
	}
	if doc.caption != "" {
		outLines = append(outLines, "caption: "+doc.caption)
	}
	outLines = append(outLines, "nodes: "+strings.Join(ordered, ", "))
	for _, e := range edges {
		fi, ti := nodePos[e.from], nodePos[e.to]
		side := ""
		if ti <= fi {
			side = " | bottom"
			fbCount++
		} else if ti-fi > 1 {
			if ffCount%2 == 0 {
				side = " | top"
			} else {
				side = " | bottom"
			}
			ffCount++
		}
		outLines = append(outLines, fmt.Sprintf("%s -> %s: %s%s", e.from, e.to, e.gain, side))
	}
	if fbCount > 0 {
		steps = append(steps, fmt.Sprintf("识别 %d 条反馈支路并标注负号/弯曲弧线", fbCount))
	}
	return strings.Join(outLines, "\n"), steps
}

func convertSFGToBlockGo(code string) (string, []string) {
	sfg := parseSFGDataGo(code)
	var steps []string
	if len(sfg.nodes) == 0 {
		return "r: io R(s) @(0,0)\ng1: box G_1 @(1,0)\ny: io Y(s) @(2,0)\nr -> g1\ng1 -> y", []string{"原信号流图为空"}
	}

	inDeg := map[string]int{}
	outDeg := map[string]int{}
	nodeOrder := map[string]int{}
	for i, n := range sfg.nodes {
		nodeOrder[n] = i
	}
	for _, e := range sfg.edges {
		inDeg[e.to]++
		outDeg[e.from]++
	}

	hasFF := false
	for _, e := range sfg.edges {
		if nodeOrder[e.to]-nodeOrder[e.from] > 1 {
			hasFF = true
			break
		}
	}
	spineRow := 0.0
	if hasFF {
		spineRow = 1.0
	}

	used := map[string]bool{}
	sfgToBlk := map[string]blkNode{}
	var nodes []blkNode
	var conns []blkConn
	occupied := map[string]bool{}

	nextCol := 0.0
	for idx, name := range sfg.nodes {
		bid := uniqueNameGo(strings.ToLower(sanitizeCtrlIDGo(name)), used)
		inc, outc := inDeg[name], outDeg[name]
		kind := "dot"
		lbl := ""
		if inc == 0 || outc == 0 {
			kind = "io"
			lbl = name
		} else if inc >= 2 {
			kind = "sum"
			lbl = "+"
		}
		bn := blkNode{id: bid, kind: kind, label: lbl, col: nextCol, row: spineRow}
		sfgToBlk[name] = bn
		nodes = append(nodes, bn)
		occupied[fmt.Sprintf("%.1f,%.1f", nextCol, spineRow)] = true

		hasAdjGain := false
		if idx+1 < len(sfg.nodes) {
			nextName := sfg.nodes[idx+1]
			for _, e := range sfg.edges {
				if e.from == name && e.to == nextName && ctrlCleanGain(e.label) != "1" {
					hasAdjGain = true
					break
				}
			}
		}
		if hasAdjGain {
			nextCol += 2
		} else {
			nextCol += 1
		}
	}

	boxIdx := 1
	upperRow, lowerRow := 0.0, spineRow+1
	allocPos := func(col, prefRow, dir float64) (float64, float64) {
		r := prefRow
		for occupied[fmt.Sprintf("%.1f,%.1f", col, r)] {
			r += dir
		}
		occupied[fmt.Sprintf("%.1f,%.1f", col, r)] = true
		return col, r
	}

	for _, e := range sfg.edges {
		fi, ti := nodeOrder[e.from], nodeOrder[e.to]
		fb := sfgToBlk[e.from]
		tb := sfgToBlk[e.to]
		gain := ctrlCleanGain(e.label)
		sign := "+"
		if tb.kind == "sum" && strings.HasPrefix(gain, "-") {
			sign = "-"
			gain = ctrlNegateGain(gain)
			steps = append(steps, fmt.Sprintf("支路 %s → %s 的负增益转为求和点负输入 (-)", e.from, e.to))
		}
		if ti > fi {
			if gain == "1" && ti == fi+1 {
				conns = append(conns, blkConn{from: fb.id, to: tb.id, sign: sign})
			} else if ti == fi+1 && tb.col-fb.col == 2 && gain != "1" {
				bCol := (fb.col + tb.col) / 2
				bid := uniqueNameGo(fmt.Sprintf("g%d", boxIdx), used)
				boxIdx++
				occupied[fmt.Sprintf("%.1f,%.1f", bCol, spineRow)] = true
				nodes = append(nodes, blkNode{id: bid, kind: "box", label: gain, col: bCol, row: spineRow})
				conns = append(conns, blkConn{from: fb.id, to: bid, sign: "+"})
				conns = append(conns, blkConn{from: bid, to: tb.id, sign: sign})
			} else {
				midCol := math.Max(fb.col, math.Min(tb.col, math.Round((fb.col+tb.col)/2)))
				bc, br := allocPos(midCol, upperRow, -1)
				kind, lbl, prefix := "box", gain, "g"
				if gain == "1" {
					kind, lbl, prefix = "dot", "", "d_ff"
				}
				bid := uniqueNameGo(fmt.Sprintf("%s%d", prefix, boxIdx), used)
				boxIdx++
				nodes = append(nodes, blkNode{id: bid, kind: kind, label: lbl, col: bc, row: br})
				conns = append(conns, blkConn{from: fb.id, to: bid, sign: "+"})
				conns = append(conns, blkConn{from: bid, to: tb.id, sign: sign})
			}
		} else {
			midCol := math.Round((fb.col + tb.col) / 2)
			bc, br := allocPos(midCol, lowerRow, 1)
			if br+1 > lowerRow {
				lowerRow = br + 1
			}
			kind, lbl, prefix := "box", gain, "h"
			if gain == "1" {
				kind, lbl, prefix = "dot", "", "fb"
			}
			bid := uniqueNameGo(fmt.Sprintf("%s%d", prefix, boxIdx), used)
			boxIdx++
			nodes = append(nodes, blkNode{id: bid, kind: kind, label: lbl, col: bc, row: br})
			conns = append(conns, blkConn{from: fb.id, to: bid, sign: "+"})
			conns = append(conns, blkConn{from: bid, to: tb.id, sign: sign})
		}
	}

	minRow := nodes[0].row
	for _, n := range nodes {
		if n.row < minRow {
			minRow = n.row
		}
	}
	if minRow != 0 {
		for i := range nodes {
			nodes[i].row -= minRow
		}
	}

	var lines []string
	if sfg.title != "" {
		lines = append(lines, "title: "+sfg.title)
	}
	if sfg.caption != "" {
		lines = append(lines, "caption: "+sfg.caption)
	}
	for _, n := range nodes {
		lp := ""
		if n.label != "" {
			lp = " " + n.label
		}
		lines = append(lines, fmt.Sprintf("%s: %s%s @(%.0f,%.0f)", n.id, n.kind, lp, n.col, n.row))
	}
	for _, c := range conns {
		sp := ""
		if c.sign == "-" {
			sp = " | -"
		}
		lines = append(lines, fmt.Sprintf("%s -> %s%s", c.from, c.to, sp))
	}
	steps = append(steps, fmt.Sprintf("已将 %d 个信号节点与 %d 条支路映射为正交控制方框图", len(sfg.nodes), len(sfg.edges)))
	return strings.Join(lines, "\n"), steps
}

type ctrlForwardPath struct {
	ID       string   `json:"id"`
	Nodes    []string `json:"nodes"`
	Gain     string   `json:"gain"`
	Cofactor string   `json:"cofactor"`
}

type ctrlLoopInfo struct {
	ID    string   `json:"id"`
	Nodes []string `json:"nodes"`
	Gain  string   `json:"gain"`
}

type ctrlSimplificationResult struct {
	Engine           string
	SimplifiedCode   string
	SFGCode          string
	BlockCode        string
	InputNode        string
	OutputNode       string
	ForwardPaths     []ctrlForwardPath
	Loops            []ctrlLoopInfo
	NonTouchingPairs []string
	Delta            string
	Numerator        string
	TransferFunction string
	LaTeX            string
	Steps            []string
}

func simplifyControlDiagramGo(engine, code string) ctrlSimplificationResult {
	sfgCode := code
	blockCode := code
	var steps []string

	if engine == "block" {
		conv, st := convertBlockToSFGGo(code)
		sfgCode = conv
		steps = append(steps, "【步骤1】将控制方框图等价转换为信号流图：")
		for _, s := range st {
			steps = append(steps, "  - "+s)
		}
	} else {
		blockCode, _ = convertSFGToBlockGo(code)
	}

	sfg := parseSFGDataGo(sfgCode)
	nodes := sfg.nodes
	if len(nodes) < 2 || len(sfg.edges) == 0 {
		return ctrlSimplificationResult{
			Engine:           engine,
			SimplifiedCode:   code,
			SFGCode:          sfgCode,
			BlockCode:        blockCode,
			Delta:            "1",
			Numerator:        "0",
			TransferFunction: "0",
			LaTeX:            "T(s) = 0",
			Steps:            []string{"节点或连线不足，无法推导闭环传递函数"},
		}
	}

	adj := map[string][]sfgEdge{}
	inCnt, outCnt := map[string]int{}, map[string]int{}
	for _, e := range sfg.edges {
		adj[e.from] = append(adj[e.from], e)
		inCnt[e.to]++
		outCnt[e.from]++
	}
	inputNode := nodes[0]
	for _, n := range nodes {
		if inCnt[n] == 0 {
			inputNode = n
			break
		}
	}
	outputNode := nodes[len(nodes)-1]
	for i := len(nodes) - 1; i >= 0; i-- {
		if outCnt[nodes[i]] == 0 && nodes[i] != inputNode {
			outputNode = nodes[i]
			break
		}
	}

	nodeBit := map[string]uint64{}
	for i, n := range nodes {
		if i < 62 {
			nodeBit[n] = 1 << uint(i)
		}
	}
	maskOf := func(path []string) uint64 {
		var m uint64
		for _, p := range path {
			m |= nodeBit[p]
		}
		return m
	}

	type rawPath struct {
		nodes []string
		mask  uint64
		gain  string
	}
	var rawPaths []rawPath
	visited := map[string]bool{inputNode: true}
	var dfsPath func(cur string, pNodes []string, gains []string)
	dfsPath = func(cur string, pNodes []string, gains []string) {
		if len(rawPaths) >= 48 {
			return
		}
		if cur == outputNode {
			g := "1"
			for _, x := range gains {
				g = ctrlMultiplyGains(g, x)
			}
			cp := append([]string{}, pNodes...)
			rawPaths = append(rawPaths, rawPath{nodes: cp, mask: maskOf(cp), gain: g})
			return
		}
		for _, e := range adj[cur] {
			if !visited[e.to] {
				visited[e.to] = true
				dfsPath(e.to, append(pNodes, e.to), append(gains, ctrlCleanGain(e.label)))
				visited[e.to] = false
			}
		}
	}
	dfsPath(inputNode, []string{inputNode}, nil)

	type rawLoop struct {
		nodes []string
		mask  uint64
		gain  string
	}
	var rawLoops []rawLoop
	seenCycles := map[string]bool{}
	var dfsCycle func(start string, startIdx int, cur string, vis map[string]bool, cNodes []string, gains []string)
	dfsCycle = func(start string, startIdx int, cur string, vis map[string]bool, cNodes []string, gains []string) {
		if len(rawLoops) >= 36 {
			return
		}
		for _, e := range adj[cur] {
			nIdx := -1
			for i, nn := range nodes {
				if nn == e.to {
					nIdx = i
					break
				}
			}
			if nIdx < startIdx {
				continue
			}
			if e.to == start {
				key := strings.Join(cNodes, "->") + "|" + strings.Join(gains, "*")
				if !seenCycles[key] {
					seenCycles[key] = true
					allG := append(append([]string{}, gains...), ctrlCleanGain(e.label))
					g := "1"
					for _, x := range allG {
						g = ctrlMultiplyGains(g, x)
					}
					cp := append(append([]string{}, cNodes...), start)
					rawLoops = append(rawLoops, rawLoop{nodes: cp, mask: maskOf(cNodes), gain: g})
				}
			} else if !vis[e.to] {
				vis[e.to] = true
				dfsCycle(start, startIdx, e.to, vis, append(cNodes, e.to), append(gains, ctrlCleanGain(e.label)))
				vis[e.to] = false
			}
		}
	}
	for i, st := range nodes {
		dfsCycle(st, i, st, map[string]bool{st: true}, []string{st}, nil)
	}

	computeDet := func(exclMask uint64) (string, []string) {
		type eligLoop struct {
			rawLoop
			label string
		}
		var elig []eligLoop
		for idx, l := range rawLoops {
			if (l.mask & exclMask) == 0 {
				elig = append(elig, eligLoop{l, fmt.Sprintf("L_%d", idx+1)})
			}
		}
		if len(elig) == 0 {
			return "1", nil
		}
		termsByOrd := map[int][]string{}
		var higher []string
		var bt func(start, ord int, usedM uint64, curProd string, lbls []string)
		bt = func(start, ord int, usedM uint64, curProd string, lbls []string) {
			if ord > 0 {
				st := curProd
				if ord%2 == 1 {
					st = ctrlNegateGain(curProd)
				}
				termsByOrd[ord] = append(termsByOrd[ord], st)
				if ord >= 2 {
					higher = append(higher, fmt.Sprintf("%s (%s)", strings.Join(lbls, ""), curProd))
				}
			}
			for i := start; i < len(elig); i++ {
				if (usedM & elig[i].mask) == 0 {
					np := elig[i].gain
					if ord > 0 {
						np = ctrlMultiplyGains(curProd, elig[i].gain)
					}
					bt(i+1, ord+1, usedM|elig[i].mask, np, append(append([]string{}, lbls...), elig[i].label))
				}
			}
		}
		bt(0, 0, 0, "1", nil)
		terms := []string{"1"}
		var ords []int
		for o := range termsByOrd {
			ords = append(ords, o)
		}
		sort.Ints(ords)
		for _, o := range ords {
			terms = append(terms, termsByOrd[o]...)
		}
		return ctrlAddGains(terms), higher
	}

	delta, nonTouch := computeDet(0)
	var fwdPaths []ctrlForwardPath
	var numTerms []string
	for idx, p := range rawPaths {
		cof, _ := computeDet(p.mask)
		fwdPaths = append(fwdPaths, ctrlForwardPath{
			ID:       fmt.Sprintf("P_%d", idx+1),
			Nodes:    p.nodes,
			Gain:     p.gain,
			Cofactor: cof,
		})
		numTerms = append(numTerms, ctrlMultiplyGains(p.gain, cof))
	}
	var loops []ctrlLoopInfo
	for idx, l := range rawLoops {
		loops = append(loops, ctrlLoopInfo{
			ID:    fmt.Sprintf("L_%d", idx+1),
			Nodes: l.nodes,
			Gain:  l.gain,
		})
	}
	numerator := ctrlAddGains(numTerms)
	tf := numerator
	if delta != "1" && numerator != "0" {
		numWrap := numerator
		if ctrlHasTopAddSub(numerator) {
			numWrap = "(" + numerator + ")"
		}
		tf = fmt.Sprintf("%s / (%s)", numWrap, delta)
	}

	steps = append(steps, fmt.Sprintf("前向通路 (%d 条)：", len(fwdPaths)))
	for _, fp := range fwdPaths {
		steps = append(steps, fmt.Sprintf("  - %s (%s): %s，余子式 Δ_%s = %s", fp.ID, strings.Join(fp.Nodes, " → "), fp.Gain, fp.ID[2:], fp.Cofactor))
	}
	steps = append(steps, fmt.Sprintf("独立回路 (%d 个)：", len(loops)))
	if len(loops) == 0 {
		steps = append(steps, "  - 无闭合反馈回路（开环拓扑）")
	} else {
		for _, lp := range loops {
			steps = append(steps, fmt.Sprintf("  - %s (%s): %s", lp.ID, strings.Join(lp.Nodes, " → "), lp.Gain))
		}
	}
	if len(nonTouch) > 0 {
		steps = append(steps, "互不接触回路组合："+strings.Join(nonTouch, ", "))
	}
	steps = append(steps, "特征式 Δ = "+delta)
	steps = append(steps, fmt.Sprintf("等效闭环传递函数 T(s) = %s/%s = %s", outputNode, inputNode, tf))

	latex := fmt.Sprintf("T(s) = \\frac{%s}{%s} = \\frac{%s}{%s}", outputNode, inputNode, numerator, delta)
	if delta == "1" {
		latex = fmt.Sprintf("T(s) = \\frac{%s}{%s} = %s", outputNode, inputNode, numerator)
	}

	simpCode := ""
	if engine == "sfg" {
		ttl := "title: 化简等效信号流图"
		if sfg.title != "" {
			ttl = "title: " + sfg.title + "（化简等效）"
		}
		simpCode = fmt.Sprintf("%s\nnodes: %s, %s\n%s -> %s: %s", ttl, inputNode, outputNode, inputNode, outputNode, tf)
	} else {
		simpCode = fmt.Sprintf("title: 等效化简闭环方框图\nr: io %s @(0,0)\neq: box %s @(1,0)\ny: io %s @(2,0)\nr -> eq\neq -> y", inputNode, tf, outputNode)
	}

	return ctrlSimplificationResult{
		Engine:           engine,
		SimplifiedCode:   simpCode,
		SFGCode:          sfgCode,
		BlockCode:        blockCode,
		InputNode:        inputNode,
		OutputNode:       outputNode,
		ForwardPaths:     fwdPaths,
		Loops:            loops,
		NonTouchingPairs: nonTouch,
		Delta:            delta,
		Numerator:        numerator,
		TransferFunction: tf,
		LaTeX:            latex,
		Steps:            steps,
	}
}
