//go:build windows

package main

import (
	"bytes"
	"encoding/binary"
	"math"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unsafe"
)

var (
	modWinmm       = syscall.NewLazyDLL("winmm.dll")
	procPlaySoundW = modWinmm.NewProc("PlaySoundW")
	soundPlayMu    sync.Mutex
)

const (
	sndAsync     = 0x0001
	sndNodefault = 0x0002
	sndMemory    = 0x0004
	sndSync      = 0x0000
)

type wavToneNote struct {
	StartSec float64
	DurSec   float64
	FreqHz   float64
	EndFreq  float64
	Gain     float64
	Triangle bool
}

func synthesizeWavBytes(notes []wavToneNote) []byte {
	const sampleRate = 22050
	maxEnd := 0.2
	for _, n := range notes {
		if n.StartSec+n.DurSec > maxEnd {
			maxEnd = n.StartSec + n.DurSec
		}
	}
	totalSamples := int(math.Ceil((maxEnd + 0.05) * sampleRate))
	pcm := make([]int16, totalSamples)

	for i := 0; i < totalSamples; i++ {
		t := float64(i) / float64(sampleRate)
		var mix float64
		for _, n := range notes {
			if t < n.StartSec || t > n.StartSec+n.DurSec {
				continue
			}
			rel := t - n.StartSec
			frac := rel / n.DurSec
			f := n.FreqHz
			if n.EndFreq > 0 && n.EndFreq != n.FreqHz {
				f = n.FreqHz + (n.EndFreq-n.FreqHz)*frac
			}
			env := 1.0
			if rel < 0.015 {
				env = rel / 0.015
			} else {
				env = math.Exp(-3.5 * frac)
			}
			phase := 2 * math.Pi * f * rel
			wave := math.Sin(phase)
			if n.Triangle {
				wave = (2.0 / math.Pi) * math.Asin(math.Sin(phase))
			}
			mix += wave * env * n.Gain
		}
		if mix > 0.92 {
			mix = 0.92
		} else if mix < -0.92 {
			mix = -0.92
		}
		pcm[i] = int16(mix * 32760)
	}

	var buf bytes.Buffer
	dataSize := uint32(len(pcm) * 2)
	buf.WriteString("RIFF")
	_ = binary.Write(&buf, binary.LittleEndian, uint32(36+dataSize))
	buf.WriteString("WAVEfmt ")
	_ = binary.Write(&buf, binary.LittleEndian, uint32(16))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	_ = binary.Write(&buf, binary.LittleEndian, uint32(sampleRate))
	_ = binary.Write(&buf, binary.LittleEndian, uint32(sampleRate*2))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(2))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(16))
	buf.WriteString("data")
	_ = binary.Write(&buf, binary.LittleEndian, dataSize)
	_ = binary.Write(&buf, binary.LittleEndian, pcm)
	return buf.Bytes()
}

func playDesktopRingtone(ringtone string) {
	tone := strings.ToLower(strings.TrimSpace(ringtone))
	if tone == "silent" || tone == "none" {
		return
	}
	var notes []wavToneNote
	switch tone {
	case "bell":
		notes = []wavToneNote{
			{0, 0.50, 880.0, 880.0, 0.35, false},
			{0.01, 0.42, 1318.5, 1318.5, 0.22, true},
			{0.34, 0.58, 880.0, 880.0, 0.32, false},
		}
	case "pulse":
		notes = []wavToneNote{
			{0, 0.14, 740.0, 740.0, 0.34, true},
			{0.16, 0.14, 987.77, 987.77, 0.34, true},
			{0.32, 0.28, 1174.66, 1174.66, 0.36, false},
		}
	case "radar":
		notes = []wavToneNote{
			{0, 0.25, 640.0, 1020.0, 0.34, false},
			{0.30, 0.27, 640.0, 1020.0, 0.34, false},
		}
	default:
		notes = []wavToneNote{
			{0, 0.30, 523.25, 523.25, 0.28, false},
			{0.10, 0.32, 659.25, 659.25, 0.30, false},
			{0.21, 0.34, 783.99, 783.99, 0.32, false},
			{0.33, 0.50, 1046.50, 1046.50, 0.26, true},
		}
	}
	wav := synthesizeWavBytes(notes)
	if len(wav) < 44 {
		return
	}
	go func(data []byte) {
		soundPlayMu.Lock()
		defer soundPlayMu.Unlock()
		_, _, _ = procPlaySoundW.Call(uintptr(unsafe.Pointer(&data[0])), 0, uintptr(sndMemory|sndSync|sndNodefault))
		runtime.KeepAlive(data)
	}(wav)
}
