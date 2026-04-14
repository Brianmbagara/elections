from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    # App
    ENVIRONMENT: str = "development"
    DEBUG: bool = False
    API_PREFIX: str = "/api/v1"
    ALLOWED_ORIGINS: List[str] = ["http://localhost:3001", "http://localhost:3002", "http://localhost:3003"]

    # Database
    DATABASE_URL: str

    # Redis
    REDIS_URL: str

    # JWT
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 1

    # Encryption
    AES_ENCRYPTION_KEY: str

    # Hyperledger Fabric
    FABRIC_GATEWAY_HOST: str = "localhost"
    FABRIC_GATEWAY_PORT: int = 7051
    FABRIC_CHANNEL_NAME: str = "election-channel"
    FABRIC_CHAINCODE_NAME: str = "voter-token"
    FABRIC_MSP_ID: str = "ElectionMSP"
    FABRIC_WALLET_PATH: str = "/crypto-config/wallets"

    # Phase controller
    CURRENT_PHASE: str = "REGISTRATION"

    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"


settings = Settings()
