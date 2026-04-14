package main

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)

// ── Data structures ───────────────────────────────────────────────────────

type TokenStatus string

const (
	TokenUnused  TokenStatus = "UNUSED"
	TokenUsed    TokenStatus = "USED"
	TokenRevoked TokenStatus = "REVOKED"
)

type VoterToken struct {
	TokenID          string      `json:"tokenId"`
	VoterID          string      `json:"voterId"`
	PollingStationID string      `json:"pollingStationId"`
	RegionID         string      `json:"regionId"`
	Status           TokenStatus `json:"status"`
	IssuedAt         string      `json:"issuedAt"`
	UsedAt           string      `json:"usedAt,omitempty"`
	RevokedAt        string      `json:"revokedAt,omitempty"`
	RevokeReason     string      `json:"revokeReason,omitempty"`
}

// ── Chaincode contract ────────────────────────────────────────────────────

type VoterTokenContract struct {
	contractapi.Contract
}

// IssueVoterToken creates a new UNUSED token on the ledger.
// Called by the backend during voter registration.
func (c *VoterTokenContract) IssueVoterToken(
	ctx contractapi.TransactionContextInterface,
	tokenJSON string,
) error {
	var token VoterToken
	if err := json.Unmarshal([]byte(tokenJSON), &token); err != nil {
		return fmt.Errorf("failed to parse token payload: %w", err)
	}

	// Validate required fields
	if token.TokenID == "" || token.VoterID == "" || token.PollingStationID == "" {
		return fmt.Errorf("tokenId, voterId, and pollingStationId are required")
	}

	// Prevent duplicate token issuance
	existing, err := ctx.GetStub().GetState(token.TokenID)
	if err != nil {
		return fmt.Errorf("ledger read error: %w", err)
	}
	if existing != nil {
		return fmt.Errorf("token %s already exists on the ledger", token.TokenID)
	}

	// Ensure only one token per voter
	voterTokenKey := "VOTER_TOKEN_" + token.VoterID
	existingVoterToken, err := ctx.GetStub().GetState(voterTokenKey)
	if err != nil {
		return fmt.Errorf("ledger read error for voter index: %w", err)
	}
	if existingVoterToken != nil {
		return fmt.Errorf("voter %s already has a token issued", token.VoterID)
	}

	token.Status = TokenUnused
	token.IssuedAt = time.Now().UTC().Format(time.RFC3339)

	tokenBytes, err := json.Marshal(token)
	if err != nil {
		return fmt.Errorf("failed to marshal token: %w", err)
	}

	// Store token on ledger
	if err := ctx.GetStub().PutState(token.TokenID, tokenBytes); err != nil {
		return fmt.Errorf("failed to write token to ledger: %w", err)
	}

	// Store voter → token index (for dedup check)
	if err := ctx.GetStub().PutState(voterTokenKey, []byte(token.TokenID)); err != nil {
		return fmt.Errorf("failed to write voter index: %w", err)
	}

	return nil
}

// QueryToken retrieves a token by ID.
func (c *VoterTokenContract) QueryToken(
	ctx contractapi.TransactionContextInterface,
	tokenID string,
) (*VoterToken, error) {
	tokenBytes, err := ctx.GetStub().GetState(tokenID)
	if err != nil {
		return nil, fmt.Errorf("ledger read error: %w", err)
	}
	if tokenBytes == nil {
		return nil, fmt.Errorf("token %s not found on ledger", tokenID)
	}

	var token VoterToken
	if err := json.Unmarshal(tokenBytes, &token); err != nil {
		return nil, fmt.Errorf("failed to parse token from ledger: %w", err)
	}
	return &token, nil
}

// MarkTokenUsed marks a token as USED during vote casting (Phase 5).
// Enforces single-vote: once USED, cannot be used again.
func (c *VoterTokenContract) MarkTokenUsed(
	ctx contractapi.TransactionContextInterface,
	tokenID string,
) error {
	token, err := c.QueryToken(ctx, tokenID)
	if err != nil {
		return err
	}

	if token.Status == TokenUsed {
		return fmt.Errorf("token %s has already been used — double vote prevented", tokenID)
	}
	if token.Status == TokenRevoked {
		return fmt.Errorf("token %s is revoked and cannot be used", tokenID)
	}

	token.Status = TokenUsed
	token.UsedAt = time.Now().UTC().Format(time.RFC3339)

	tokenBytes, err := json.Marshal(token)
	if err != nil {
		return fmt.Errorf("failed to marshal updated token: %w", err)
	}
	return ctx.GetStub().PutState(tokenID, tokenBytes)
}

// RevokeToken revokes a token (e.g. registration rejected, duplicate detected).
func (c *VoterTokenContract) RevokeToken(
	ctx contractapi.TransactionContextInterface,
	tokenID string,
	reason string,
) error {
	token, err := c.QueryToken(ctx, tokenID)
	if err != nil {
		return err
	}

	if token.Status == TokenUsed {
		return fmt.Errorf("cannot revoke token %s — vote already cast", tokenID)
	}

	token.Status = TokenRevoked
	token.RevokedAt = time.Now().UTC().Format(time.RFC3339)
	token.RevokeReason = reason

	tokenBytes, err := json.Marshal(token)
	if err != nil {
		return fmt.Errorf("failed to marshal revoked token: %w", err)
	}
	return ctx.GetStub().PutState(tokenID, tokenBytes)
}

// GetTokenHistory returns the full transaction history for a token (for audit).
func (c *VoterTokenContract) GetTokenHistory(
	ctx contractapi.TransactionContextInterface,
	tokenID string,
) ([]map[string]interface{}, error) {
	iterator, err := ctx.GetStub().GetHistoryForKey(tokenID)
	if err != nil {
		return nil, fmt.Errorf("failed to get history: %w", err)
	}
	defer iterator.Close()

	var history []map[string]interface{}
	for iterator.HasNext() {
		record, err := iterator.Next()
		if err != nil {
			return nil, err
		}
		entry := map[string]interface{}{
			"txId":      record.TxId,
			"timestamp": record.Timestamp.String(),
			"isDelete":  record.IsDelete,
			"value":     string(record.Value),
		}
		history = append(history, entry)
	}
	return history, nil
}

// ── Main ──────────────────────────────────────────────────────────────────

func main() {
	chaincode, err := contractapi.NewChaincode(&VoterTokenContract{})
	if err != nil {
		panic(fmt.Sprintf("error creating voter-token chaincode: %s", err))
	}
	if err := chaincode.Start(); err != nil {
		panic(fmt.Sprintf("error starting voter-token chaincode: %s", err))
	}
}

// CastVote stores an encrypted vote payload on the ledger.
// Called once per position per voter session.
func (c *VoterTokenContract) CastVote(
	ctx contractapi.TransactionContextInterface,
	voteJSON string,
) error {
	var payload map[string]string
	if err := json.Unmarshal([]byte(voteJSON), &payload); err != nil {
		return fmt.Errorf("failed to parse vote payload: %w", err)
	}

	txID := payload["txId"]
	sessionID := payload["sessionId"]
	position := payload["position"]

	if txID == "" || sessionID == "" || position == "" {
		return fmt.Errorf("txId, sessionId, and position are required")
	}

	// Prevent duplicate transaction
	existing, err := ctx.GetStub().GetState("VOTE_" + txID)
	if err != nil {
		return fmt.Errorf("ledger read error: %w", err)
	}
	if existing != nil {
		return fmt.Errorf("transaction %s already exists on ledger", txID)
	}

	voteRecord := map[string]string{
		"txId":             txID,
		"sessionId":        sessionID,
		"position":         position,
		"encryptedPayload": payload["encryptedPayload"],
		"timestamp":        time.Now().UTC().Format(time.RFC3339),
	}
	voteBytes, err := json.Marshal(voteRecord)
	if err != nil {
		return fmt.Errorf("failed to marshal vote: %w", err)
	}

	return ctx.GetStub().PutState("VOTE_"+txID, voteBytes)
}

// QueryVote retrieves an encrypted vote record by transaction ID.
func (c *VoterTokenContract) QueryVote(
	ctx contractapi.TransactionContextInterface,
	txID string,
) (map[string]string, error) {
	voteBytes, err := ctx.GetStub().GetState("VOTE_" + txID)
	if err != nil {
		return nil, fmt.Errorf("ledger read error: %w", err)
	}
	if voteBytes == nil {
		return nil, fmt.Errorf("vote transaction %s not found", txID)
	}

	var record map[string]string
	if err := json.Unmarshal(voteBytes, &record); err != nil {
		return nil, fmt.Errorf("failed to parse vote record: %w", err)
	}
	return record, nil
}
