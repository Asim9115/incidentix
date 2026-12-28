package collector

import (
	"sort"

	"github.com/shirou/gopsutil/v4/process"
)

type ProcessStat struct {
	PID        int32   `json:"pid"`
	Name       string  `json:"name"`
	CPUPercent float64 `json:"cpu_percent"`
	MemPercent float32 `json:"mem_percent"`
}

// CollectTopProcesses returns the top n running processes sorted by CPU or memory usage.
func CollectTopProcesses(n int, byMemory bool) []ProcessStat {
	if n <= 0 {
		return nil
	}
	procs, err := process.Processes()
	if err != nil {
		return nil
	}

	stats := make([]ProcessStat, 0, len(procs))
	for _, p := range procs {
		name, err := p.Name()
		if err != nil || name == "" {
			continue
		}
		cpuPct, _ := p.CPUPercent()
		memPct, _ := p.MemoryPercent()
		stats = append(stats, ProcessStat{
			PID:        p.Pid,
			Name:       name,
			CPUPercent: cpuPct,
			MemPercent: memPct,
		})
	}

	sort.Slice(stats, func(i, j int) bool {
		if byMemory {
			return stats[i].MemPercent > stats[j].MemPercent
		}
		return stats[i].CPUPercent > stats[j].CPUPercent
	})

	if len(stats) > n {
		stats = stats[:n]
	}
	return stats
}
