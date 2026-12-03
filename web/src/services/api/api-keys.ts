import { apiBaseURL, http } from "./request";

export type UserAPIKeyItem = {
    id: string;
    name: string;
    keyPrefix: string;
    keyLast4: string;
    expiresAt?: string | null;
    lastUsedAt?: string | null;
    createdAt: string;
    updatedAt: string;
};

export type UserAPIKeyListResponse = {
    keys: UserAPIKeyItem[];
    limit: number;
    prefix: string;
};

export type CreateUserAPIKeyPayload = {
    name: string;
    expiresInDays?: number;
};

export type CreatedUserAPIKeyResponse = {
    key: UserAPIKeyItem;
    secret: string;
};

export type APIKeyAllowedEndpoint = {
    method: string;
    path: string;
    category: string;
    summary: string;
    publicRead?: boolean;
};

export type APIKeyEndpointsResponse = {
    prefix: string;
    authModes: string[];
    endpoints: APIKeyAllowedEndpoint[];
};

export type OpenAPISchemaObject = {
    $ref?: string;
    type?: string;
    format?: string;
    description?: string;
    enum?: Array<string | number | boolean>;
    default?: unknown;
    example?: unknown;
    nullable?: boolean;
    required?: string[];
    properties?: Record<string, OpenAPISchemaObject>;
    items?: OpenAPISchemaObject;
    additionalProperties?: boolean | OpenAPISchemaObject;
    oneOf?: OpenAPISchemaObject[];
    anyOf?: OpenAPISchemaObject[];
    allOf?: OpenAPISchemaObject[];
    minimum?: number;
    maximum?: number;
    minLength?: number;
    maxLength?: number;
};

export type OpenAPIParameterObject = {
    $ref?: string;
    name?: string;
    in?: "path" | "query" | "header" | "cookie";
    required?: boolean;
    description?: string;
    schema?: OpenAPISchemaObject;
};

export type OpenAPIResponseObject = {
    $ref?: string;
    description?: string;
    content?: Record<string, { schema?: OpenAPISchemaObject }>;
};

export type OpenAPIOperationObject = {
    tags?: string[];
    summary?: string;
    description?: string;
    operationId?: string;
    security?: Array<Record<string, string[]>>;
    parameters?: OpenAPIParameterObject[];
    requestBody?: {
        required?: boolean;
        description?: string;
        content?: Record<string, { schema?: OpenAPISchemaObject; example?: unknown }>;
    };
    responses?: Record<string, OpenAPIResponseObject>;
};

export type OpenAPIPathItem = {
    parameters?: OpenAPIParameterObject[];
    get?: OpenAPIOperationObject;
    post?: OpenAPIOperationObject;
    put?: OpenAPIOperationObject;
    patch?: OpenAPIOperationObject;
    delete?: OpenAPIOperationObject;
    head?: OpenAPIOperationObject;
};

export type OpenAPIDocument = {
    openapi: string;
    info: {
        title: string;
        version: string;
        description?: string;
    };
    servers?: Array<{ url: string; description?: string }>;
    security?: Array<Record<string, string[]>>;
    tags?: Array<{ name: string; description?: string }>;
    paths: Record<string, OpenAPIPathItem>;
    components?: {
        schemas?: Record<string, OpenAPISchemaObject>;
        parameters?: Record<string, OpenAPIParameterObject>;
        responses?: Record<string, OpenAPIResponseObject>;
        securitySchemes?: Record<string, Record<string, unknown>>;
    };
};

export type PublicCatalogParameter = {
    name: string;
    label?: string;
    type?: string;
    binding?: string;
    default?: unknown;
    enabled?: boolean;
    values?: Array<string | number>;
    min?: number;
    max?: number;
    step?: number;
    pricing?: boolean;
};

export type PublicCatalogModel = {
    id: string;
    modelKey: string;
    displayName?: string;
    description?: string;
    capability?: string;
    protocol?: string;
    tags?: string[];
    capabilityConfig?: Record<string, {
        maxOutputs?: number;
        parameters?: PublicCatalogParameter[];
    }>;
};

export type PublicCatalogChannel = {
    id: string;
    name?: string;
    displayName?: string;
    models?: PublicCatalogModel[];
};

export type PublicModelCatalogResponse = {
    source?: string;
    channels?: PublicCatalogChannel[];
    models?: PublicCatalogModel[];
};

export const userAPIKeysQueryKey = ["user-api-keys"] as const;
export const apiKeyEndpointsQueryKey = ["api-key-endpoints"] as const;
export const openAPIDocumentQueryKey = ["openapi-document"] as const;
export const publicModelCatalogQueryKey = ["public-model-catalog"] as const;

export function listUserAPIKeys(signal?: AbortSignal) {
    return http.get<UserAPIKeyListResponse>("/user/api-keys", { signal });
}

export function createUserAPIKey(payload: CreateUserAPIKeyPayload) {
    return http.post<CreatedUserAPIKeyResponse>("/user/api-keys", payload);
}

export function deleteUserAPIKey(id: string) {
    return http.delete<{ deleted: boolean }>(`/user/api-keys/${encodeURIComponent(id)}`);
}

export function getAPIKeyEndpoints(signal?: AbortSignal) {
    return http.get<APIKeyEndpointsResponse>("/api-keys/endpoints", { session: "public", signal });
}

export function getPublicModelCatalog(signal?: AbortSignal) {
    return http.get<PublicModelCatalogResponse>("/model-catalog", { session: "public", signal });
}

export async function getOpenAPIDocument(signal?: AbortSignal): Promise<OpenAPIDocument> {
    const base = apiBaseURL.replace(/\/$/, "");
    const response = await fetch(`${base}/openapi.json`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal,
    });
    if (!response.ok) {
        throw new Error(`加载 OpenAPI 规范失败（HTTP ${response.status}）`);
    }
    return (await response.json()) as OpenAPIDocument;
}
