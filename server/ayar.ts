// MCP kapısı varsayılan KAPALI: kurum kurulumu yapay zekâ bağlantısını kendisi açar (MCP_ACIK=1).
// Portföy demosu deploy/docker-compose.ortak.yml içinde açar.
export const mcpAcikMi = (ortam: Record<string, string | undefined>): boolean => ortam.MCP_ACIK === '1';
