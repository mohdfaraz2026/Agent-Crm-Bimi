const { AgentSource } = require('../models');
const logger = require('../utils/logger');

const REPLICATION_ENDPOINT_PATH = '/api/internal/bimi/agents/store';

const normalizeString = (value) => {
  const trimmed = String(value || '').trim();
  return trimmed || undefined;
};

const toPlainObject = (value) => {
  if (!value) return {};
  if (typeof value.toObject === 'function') {
    return value.toObject({ flattenMaps: true, virtuals: false, getters: false });
  }
  return value;
};

async function resolveSourceName(source) {
  if (!source) return undefined;

  if (typeof source === 'object' && source !== null && source.name) {
    return normalizeString(source.name);
  }

  try {
    const sourceDoc = await AgentSource.findById(source).select('name').lean();
    return normalizeString(sourceDoc?.name);
  } catch (error) {
    logger.warn('[MainCrmReplication] Failed to resolve source name', {
      source: String(source),
      error: error.message,
    });
    return undefined;
  }
}

async function buildMainCrmAgentPayload(agent, context = {}) {
  const rawAgent = toPlainObject(agent);
  const sourceName = await resolveSourceName(rawAgent.source);
  const bimiSourceName = sourceName ? `bimi-${sourceName}` : 'bimi';

  return {
    sourceSystem: 'bimi',
    sourceSystemId: String(rawAgent._id),
    sourceSystemLabel: 'BIMI',
    sourceSystemCreatedAt: rawAgent.createdAt || new Date(),
    context: {
      creationMode: normalizeString(context.creationMode) || 'unknown',
      origin: 'bimi',
      preserveUniqueId: false,
    },
    agent: {
      uniqueId: normalizeString(rawAgent.uniqueId),
      email: normalizeString(rawAgent.email),
      email2: normalizeString(rawAgent.email2),
      email3: normalizeString(rawAgent.email3),
      firstName: normalizeString(rawAgent.firstName),
      lastName: normalizeString(rawAgent.lastName),
      phone: normalizeString(rawAgent.phone),
      countryCode: normalizeString(rawAgent.countryCode),
      alternatePhone: normalizeString(rawAgent.alternatePhone),
      alternatePhone2: normalizeString(rawAgent.alternatePhone2),
      alternateCountryCode: normalizeString(rawAgent.alternateCountryCode),
      alternateCountryCode2: normalizeString(rawAgent.alternateCountryCode2),
      designation: normalizeString(rawAgent.designation),
      experience: normalizeString(rawAgent.experience),
      qualification: normalizeString(rawAgent.qualification),
      companyName: normalizeString(rawAgent.companyName || rawAgent.company_name),
      companyType: normalizeString(rawAgent.companyType),
      registrationNumber: normalizeString(rawAgent.registrationNumber),
      establishedYear: rawAgent.establishedYear,
      website: normalizeString(rawAgent.website),
      address: normalizeString(rawAgent.address || rawAgent.company_address),
      city: normalizeString(rawAgent.city),
      state: normalizeString(rawAgent.state),
      pincode: normalizeString(rawAgent.pincode),
      country: normalizeString(rawAgent.country) || 'India',
      latitude: rawAgent.latitude,
      longitude: rawAgent.longitude,
      specialization: Array.isArray(rawAgent.specialization) ? rawAgent.specialization.filter(Boolean) : [],
      servicesOffered: Array.isArray(rawAgent.servicesOffered) ? rawAgent.servicesOffered.filter(Boolean) : [],
      currentStudents: normalizeString(rawAgent.currentStudents),
      teamSize: normalizeString(rawAgent.teamSize),
      annualRevenue: normalizeString(rawAgent.annualRevenue),
      partnershipType: normalizeString(rawAgent.partnershipType),
      expectedStudents: normalizeString(rawAgent.expectedStudents),
      marketingBudget: normalizeString(rawAgent.marketingBudget),
      whyPartner: normalizeString(rawAgent.whyPartner),
      references: normalizeString(rawAgent.references),
      additionalInfo: normalizeString(rawAgent.additionalInfo || rawAgent.description),
      approvalStatus: normalizeString(rawAgent.approvalStatus),
      status: normalizeString(rawAgent.status),
      sourceName: bimiSourceName,
    },
  };
}

async function replicateAgentCreateToMain(agent, context = {}) {
  const baseUrl = normalizeString(process.env.MAIN_CRM_INTERNAL_URL);
  const replicationKey = normalizeString(process.env.BIMI_TO_MAIN_REPLICATION_KEY);

  if (!baseUrl || !replicationKey) {
    logger.warn('[MainCrmReplication] Skipped because configuration is missing', {
      hasBaseUrl: Boolean(baseUrl),
      hasReplicationKey: Boolean(replicationKey),
      email: agent?.email,
      creationMode: context.creationMode,
    });
    return { ok: false, skipped: true, reason: 'missing_configuration' };
  }

  try {
    const payload = await buildMainCrmAgentPayload(agent, context);
    const endpointUrl = `${baseUrl.replace(/\/$/, '')}${REPLICATION_ENDPOINT_PATH}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(endpointUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-replication-key': replicationKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const responseBody = await response.json().catch(() => ({}));

      if (!response.ok) {
        logger.warn('[MainCrmReplication] Main CRM rejected replication', {
          status: response.status,
          sourceSystemId: payload.sourceSystemId,
          email: payload.agent.email,
          creationMode: context.creationMode,
          message: responseBody?.message,
        });
        return { ok: false, skipped: false, status: response.status, responseBody };
      }

      logger.info('[MainCrmReplication] Replication completed', {
        sourceSystemId: payload.sourceSystemId,
        email: payload.agent.email,
        creationMode: context.creationMode,
        status: responseBody?.data?.status || 'created',
      });
        return { ok: true, skipped: false, responseBody };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    logger.error('[MainCrmReplication] Replication request failed', {
      error: error.message,
      email: agent?.email,
      creationMode: context.creationMode,
    });
    return { ok: false, skipped: false, reason: 'request_failed', error: error.message };
  }
}

module.exports = {
  buildMainCrmAgentPayload,
  replicateAgentCreateToMain,
};