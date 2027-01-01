package tz

import (
	"time"
	_ "time/tzdata"
)

// China is the canonical Asia/Shanghai (UTC+8) timezone used across Logos.
var China = loadChinaLocation()

func loadChinaLocation() *time.Location {
	if loc, err := time.LoadLocation("Asia/Shanghai"); err == nil {
		return loc
	}
	return time.FixedZone("CST", 8*3600)
}

// Now returns the current time in Asia/Shanghai (UTC+8).
func Now() time.Time {
	return time.Now().In(China)
}

// InitGlobal sets time.Local to Asia/Shanghai so all local formatting uses China time.
func InitGlobal() {
	time.Local = China
}
