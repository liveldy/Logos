//go:build !windows

package main

func listOSLocalDrives() []localPickerRoot {
	return []localPickerRoot{
		{ID: "drive_root", Label: "根目录 (/)", Path: "/", Kind: "drive"},
	}
}
