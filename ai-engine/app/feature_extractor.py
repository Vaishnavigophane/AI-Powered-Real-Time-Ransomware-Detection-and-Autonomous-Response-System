from pydantic import BaseModel, Field


class BehaviorFeatures(BaseModel):
    host: str
    processName: str | None = None
    fileCreationRate: float | None = Field(default=None, ge=0)
    fileModificationRate: float | None = Field(default=None, ge=0)
    fileDeletionRate: float | None = Field(default=None, ge=0)
    processCreationCount: float | None = Field(default=None, ge=0)
    processTerminationCount: float | None = Field(default=None, ge=0)
    registryOperations: float | None = Field(default=None, ge=0)
    networkConnections: float | None = Field(default=None, ge=0)
    dnsRequests: float | None = Field(default=None, ge=0)
    suspiciousApiCalls: float | None = Field(default=None, ge=0)
    loadedModules: list[str] = []
    mutexActivity: list[str] = []
    commandExecution: list[str] = []


def vectorize(features: BehaviorFeatures) -> dict[str, float]:
    values = {
        "file_creation_rate": features.fileCreationRate,
        "file_modification_rate": features.fileModificationRate,
        "file_deletion_rate": features.fileDeletionRate,
        "process_creation_count": features.processCreationCount,
        "process_termination_count": features.processTerminationCount,
        "registry_operations": features.registryOperations,
        "network_connections": features.networkConnections,
        "dns_requests": features.dnsRequests,
        "suspicious_api_calls": features.suspiciousApiCalls,
    }
    return {key: value for key, value in values.items() if value is not None}
