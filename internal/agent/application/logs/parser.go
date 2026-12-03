
package logs

import (
    "encoding/json"
    "fmt"
)

type Parser struct{}

func NewParser() *Parser {
    return &Parser{}
}

func (p *Parser) Parse(data []byte) (RawLog, error) {
    var entry RawLog

    if err := json.Unmarshal(data, &entry); err != nil {
        return RawLog{}, fmt.Errorf("parsing journal JSON: %w", err)
    }

    if entry.Message == "" {
        return RawLog{}, fmt.Errorf("journal entry has empty message")
    }

    return entry, nil
}
