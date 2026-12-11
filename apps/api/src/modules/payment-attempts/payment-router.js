import ApiError from '../../utils/ApiError.js';

const SUPPORTED_ROUTE_RULES = Object.freeze({
  mock: Object.freeze({
    mock: {
      routeType: 'direct',
      senderDisplayName: 'Mock Payer Channel (Dev / Testing Only)',
    },
  }),
  open_payments: Object.freeze({
    open_payments: {
      routeType: 'interledger_open_payments',
      senderDisplayName: 'Open Payments Wallet (Interledger)',
    },
  }),
  cbe: Object.freeze({
    cbe: {
      routeType: 'direct',
      senderDisplayName: 'Commercial Bank of Ethiopia (CBE)',
    },
    chapa: {
      routeType: 'chapa_gateway',
      senderDisplayName: 'CBE Bank / CBE Birr (via Chapa Gateway)',
    },
  }),
  telebirr: Object.freeze({
    telebirr: {
      routeType: 'direct',
      senderDisplayName: 'Telebirr Mobile Money',
    },
    chapa: {
      routeType: 'chapa_gateway',
      senderDisplayName: 'Telebirr Wallet (via Chapa Gateway)',
    },
  }),
  chapa: Object.freeze({
    chapa: {
      routeType: 'direct',
      senderDisplayName: 'Chapa Hosted Checkout (All ETB Channels)',
    },
  }),
});

export const buildCheckoutPaymentOptions = ({ eligibleDestinations = [] }) => {
  const options = [];

  for (const entry of eligibleDestinations) {
    const destCode = entry.connection.providerCode;
    const destConnId = String(entry.connection._id ?? entry.connection.id);

    for (const [senderCode, destinationsMap] of Object.entries(SUPPORTED_ROUTE_RULES)) {
      const rule = destinationsMap[destCode];
      if (!rule) {
        continue;
      }

      options.push({
        routeKey: `${rule.routeType}:${senderCode}:${destConnId}`,
        routeType: rule.routeType,
        senderProviderCode: senderCode,
        senderDisplayName: rule.senderDisplayName,
        destinationConnectionId: destConnId,
        destinationProviderCode: destCode,
        destinationLabel: entry.connection.label,
        kind: entry.adapter.kind,
        isSimulated: Boolean(entry.connection.isSimulated),
        supportsSenderWalletInput: senderCode === 'open_payments',
      });
    }
  }

  return options;
};

export const resolvePaymentRoute = ({
  eligibleDestinations = [],
  senderProviderCode,
  destinationConnectionId,
  connectionId,
  routeKey,
}) => {
  const options = buildCheckoutPaymentOptions({ eligibleDestinations });

  if (routeKey) {
    const byKey = options.find((item) => item.routeKey === routeKey);
    if (!byKey) {
      throw ApiError.badRequest(
        `Payment route "${routeKey}" is not available for this payment request`
      );
    }
    return {
      option: byKey,
      matchedDestination: eligibleDestinations.find(
        (entry) =>
          String(entry.connection._id ?? entry.connection.id) ===
          byKey.destinationConnectionId
      ),
    };
  }

  const targetDestinationId = destinationConnectionId || connectionId || null;

  if (senderProviderCode && targetDestinationId) {
    const normalizedSender = senderProviderCode.trim().toLowerCase();
    const targetDest = eligibleDestinations.find(
      (entry) =>
        String(entry.connection._id ?? entry.connection.id) ===
        String(targetDestinationId)
    );

    if (!targetDest) {
      throw ApiError.badRequest(
        'Selected receiver destination connection is unavailable for this request'
      );
    }

    const matchedOption = options.find(
      (item) =>
        item.senderProviderCode === normalizedSender &&
        item.destinationConnectionId === String(targetDestinationId)
    );

    if (!matchedOption) {
      throw ApiError.badRequest(
        `No supported payment route from sender method "${normalizedSender}" to receiver destination "${targetDest.connection.providerCode}"`
      );
    }

    return {
      option: matchedOption,
      matchedDestination: targetDest,
    };
  }

  if (senderProviderCode && !targetDestinationId) {
    const normalizedSender = senderProviderCode.trim().toLowerCase();
    const compatibleOptions = options.filter(
      (item) => item.senderProviderCode === normalizedSender
    );

    if (compatibleOptions.length === 0) {
      throw ApiError.badRequest(
        `Sender payment method "${normalizedSender}" is not supported by this payment request's receiver destinations`
      );
    }

    if (compatibleOptions.length > 1) {
      throw ApiError.badRequest(
        'Multiple receiver destination accounts support this method; specify destinationConnectionId or routeKey'
      );
    }

    const chosen = compatibleOptions[0];
    return {
      option: chosen,
      matchedDestination: eligibleDestinations.find(
        (entry) =>
          String(entry.connection._id ?? entry.connection.id) ===
          chosen.destinationConnectionId
      ),
    };
  }

  if (targetDestinationId) {
    const fallbackOption = options.find(
      (item) => item.destinationConnectionId === String(targetDestinationId)
    );
    if (!fallbackOption) {
      throw ApiError.badRequest(
        'Selected payment provider connection is unavailable for this request'
      );
    }

    return {
      option: fallbackOption,
      matchedDestination: eligibleDestinations.find(
        (entry) =>
          String(entry.connection._id ?? entry.connection.id) ===
          fallbackOption.destinationConnectionId
      ),
    };
  }

  throw ApiError.badRequest(
    'Specify senderProviderCode (and destinationConnectionId if needed) or routeKey'
  );
};
