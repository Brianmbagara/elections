import json
import uuid
from datetime import datetime

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class BlockchainService:
    """
    Interface to Hyperledger Fabric gateway.
    Submits transactions to the voter-token chaincode.
    """

    def __init__(self):
        self._gateway = None

    async def _get_gateway(self):
        """Lazy-initialize Fabric gateway connection."""
        if self._gateway is not None:
            return self._gateway

        try:
            # fabric-sdk-py gateway setup
            # In production: load identity from wallet, connect to peer
            from hfc.fabric import Client as FabricClient
            self._gateway = FabricClient(net_profile=None)
            logger.info("Fabric gateway connected", host=settings.FABRIC_GATEWAY_HOST)
        except Exception as e:
            logger.warning("Fabric gateway unavailable — using stub mode", error=str(e))
            self._gateway = "STUB"

        return self._gateway

    async def issue_voter_token(
        self,
        voter_id: str,
        polling_station_id: str,
        region_id: str,
    ) -> str:
        """
        Submit IssueVoterToken transaction to Fabric chaincode.
        Returns the token ID stored on the ledger.
        """
        token_id = f"TOKEN-{uuid.uuid4().hex.upper()}"
        gateway = await self._get_gateway()

        if gateway == "STUB":
            # Development stub — returns deterministic token
            logger.warning("Using blockchain stub", voter_id=voter_id)
            return token_id

        payload = {
            "tokenId": token_id,
            "voterId": voter_id,
            "pollingStationId": polling_station_id,
            "regionId": region_id,
            "issuedAt": datetime.utcnow().isoformat(),
            "status": "UNUSED",
        }

        try:
            response = await gateway.chaincode_invoke(
                requestor_name="admin",
                channel_name=settings.FABRIC_CHANNEL_NAME,
                peers=["peer0.election.com"],
                fcn="IssueVoterToken",
                args=[json.dumps(payload)],
                cc_name=settings.FABRIC_CHAINCODE_NAME,
                wait_for_event=True,
            )
            logger.info("Token issued on blockchain", token_id=token_id, voter_id=voter_id)
            return token_id
        except Exception as e:
            logger.error("Blockchain token issuance failed", error=str(e), voter_id=voter_id)
            raise

    async def validate_token(self, token_id: str) -> dict:
        """
        Query chaincode to get token status.
        Returns: {status: UNUSED|USED|REVOKED, issued_at, voter_id}
        """
        gateway = await self._get_gateway()

        if gateway == "STUB":
            return {"status": "UNUSED", "token_id": token_id}

        try:
            result = await gateway.chaincode_query(
                requestor_name="admin",
                channel_name=settings.FABRIC_CHANNEL_NAME,
                peers=["peer0.election.com"],
                fcn="QueryToken",
                args=[token_id],
                cc_name=settings.FABRIC_CHAINCODE_NAME,
            )
            return json.loads(result)
        except Exception as e:
            logger.error("Token query failed", error=str(e), token_id=token_id)
            raise

    async def revoke_token(self, token_id: str, reason: str) -> bool:
        """Revoke a voter token (e.g. registration rejected)."""
        gateway = await self._get_gateway()

        if gateway == "STUB":
            return True

        try:
            await gateway.chaincode_invoke(
                requestor_name="admin",
                channel_name=settings.FABRIC_CHANNEL_NAME,
                peers=["peer0.election.com"],
                fcn="RevokeToken",
                args=[token_id, reason],
                cc_name=settings.FABRIC_CHAINCODE_NAME,
                wait_for_event=True,
            )
            return True
        except Exception as e:
            logger.error("Token revocation failed", error=str(e), token_id=token_id)
            raise

    async def cast_vote(
        self,
        session_id: str,
        position: str,
        encrypted_payload: str,
    ) -> str:
        """
        Submit an encrypted vote to Fabric.
        Returns the transaction ID written to the ledger.
        """
        import uuid
        tx_id = f"TX-{uuid.uuid4().hex.upper()}"
        gateway = await self._get_gateway()

        if gateway == "STUB":
            logger.warning("Vote cast using blockchain stub", session_id=session_id, position=position)
            return tx_id

        try:
            response = await gateway.chaincode_invoke(
                requestor_name="admin",
                channel_name=settings.FABRIC_CHANNEL_NAME,
                peers=["peer0.election.com"],
                fcn="CastVote",
                args=[
                    json.dumps({
                        "txId": tx_id,
                        "sessionId": session_id,
                        "position": position,
                        "encryptedPayload": encrypted_payload,
                    })
                ],
                cc_name=settings.FABRIC_CHAINCODE_NAME,
                wait_for_event=True,
            )
            logger.info("Vote written to blockchain", tx_id=tx_id, position=position)
            return tx_id
        except Exception as e:
            logger.error("Vote blockchain write failed", error=str(e), session_id=session_id)
            raise

    async def mark_token_used(self, token_id: str) -> bool:
        """Mark a voter token as USED — atomic double-vote prevention on ledger."""
        gateway = await self._get_gateway()

        if gateway == "STUB":
            return True

        try:
            await gateway.chaincode_invoke(
                requestor_name="admin",
                channel_name=settings.FABRIC_CHANNEL_NAME,
                peers=["peer0.election.com"],
                fcn="MarkTokenUsed",
                args=[token_id],
                cc_name=settings.FABRIC_CHAINCODE_NAME,
                wait_for_event=True,
            )
            return True
        except Exception as e:
            logger.error("Mark token used failed", error=str(e), token_id=token_id)
            raise

    async def query_vote(self, tx_id: str) -> dict:
        """Retrieve an encrypted vote record from Fabric by transaction ID."""
        gateway = await self._get_gateway()

        if gateway == "STUB":
            # Stub returns a fake encrypted payload for testing
            return {
                "txId": tx_id,
                "encryptedPayload": None,  # Stub: no real payload
                "sessionId": "stub-session",
                "position": "MCA",
            }

        try:
            result = await gateway.chaincode_query(
                requestor_name="admin",
                channel_name=settings.FABRIC_CHANNEL_NAME,
                peers=["peer0.election.com"],
                fcn="QueryVote",
                args=[tx_id],
                cc_name=settings.FABRIC_CHAINCODE_NAME,
            )
            return json.loads(result)
        except Exception as e:
            logger.error("Vote query failed", error=str(e), tx_id=tx_id)
            raise
