from pydantic import BaseModel, Field


MODEL_FEATURES = [
    "fileCreationRate",
    "fileModificationRate",
    "fileDeletionRate",
    "fileRenameRate",
    "fileOperationCount",
    "processCreationCount",
    "processTerminationCount",
    "processCpuPercent",
    "processMemoryMb",
    "networkConnections",
    "networkConnectionEvents",
    "networkConnectionRate",
    "registryOperations",
    "dnsRequests",
    "suspiciousApiCalls",
]


class BehaviorFeatures(BaseModel):
    host: str
    endpointId: str | None = None
    featureVersion: str | None = None
    windowSeconds: float | None = Field(default=None, gt=0)
    observedAt: str | None = None
    processName: str | None = None
    fileCreationRate: float | None = Field(default=None, ge=0)
    fileModificationRate: float | None = Field(default=None, ge=0)
    fileDeletionRate: float | None = Field(default=None, ge=0)
    fileRenameRate: float | None = Field(default=None, ge=0)
    fileOperationCount: float | None = Field(default=None, ge=0)
    processCreationCount: float | None = Field(default=None, ge=0)
    processTerminationCount: float | None = Field(default=None, ge=0)
    processCpuPercent: float | None = Field(default=None, ge=0)
    processMemoryMb: float | None = Field(default=None, ge=0)
    registryOperations: float | None = Field(default=None, ge=0)
    networkConnections: float | None = Field(default=None, ge=0)
    networkConnectionEvents: float | None = Field(default=None, ge=0)
    networkConnectionRate: float | None = Field(default=None, ge=0)
    dnsRequests: float | None = Field(default=None, ge=0)
    suspiciousApiCalls: float | None = Field(default=None, ge=0)
    loadedModules: list[str] = Field(default_factory=list)
    mutexActivity: list[str] = Field(default_factory=list)
    commandExecution: list[str] = Field(default_factory=list)

    def model_vector(self) -> list[float | None]:
        return [getattr(self, field) for field in MODEL_FEATURES]


def vectorize(features: BehaviorFeatures) -> dict[str, float]:
    values = {
        "file_creation_rate": features.fileCreationRate,
        "file_modification_rate": features.fileModificationRate,
        "file_deletion_rate": features.fileDeletionRate,
        "file_rename_rate": features.fileRenameRate,
        "file_operation_count": features.fileOperationCount,
        "process_creation_count": features.processCreationCount,
        "process_termination_count": features.processTerminationCount,
        "process_cpu_percent": features.processCpuPercent,
        "process_memory_mb": features.processMemoryMb,
        "registry_operations": features.registryOperations,
        "network_connections": features.networkConnections,
        "dns_requests": features.dnsRequests,
        "suspicious_api_calls": features.suspiciousApiCalls,
    }
    return {key: value for key, value in values.items() if value is not None}
