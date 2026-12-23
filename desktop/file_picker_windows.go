//go:build windows

package main

import (
	"fmt"
	"os"
	"syscall"
)

func listOSLocalDrives() []localPickerRoot {
	drives := make([]localPickerRoot, 0, 8)
	var mask uint32
	if k32 := syscall.NewLazyDLL("kernel32.dll"); k32 != nil {
		if proc := k32.NewProc("GetLogicalDrives"); proc != nil {
			r1, _, _ := proc.Call()
			mask = uint32(r1)
		}
	}
	for i := 0; i < 26; i++ {
		if mask != 0 && (mask&(1<<uint(i))) == 0 {
			continue
		}
		letter := string(rune('A' + i))
		root := letter + `:\`
		if st, err := os.Stat(root); err == nil && st.IsDir() {
			drives = append(drives, localPickerRoot{
				ID:    "drive_" + letter,
				Label: fmt.Sprintf("本地磁盘 (%s:)", letter),
				Path:  root,
				Kind:  "drive",
			})
		}
	}
	return drives
}
