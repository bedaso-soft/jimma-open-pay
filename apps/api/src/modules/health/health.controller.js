export const createHealthController = ({
  env,
  getDatabaseStatus,
  isDatabaseReady,
}) => {
  const getHealth = (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'jimma-open-pay-api',
        environment: env.NODE_ENV,
        database: getDatabaseStatus(),
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      requestId: req.id ?? null,
    });
  };

  const getReady = (req, res) => {
    const ready = isDatabaseReady();
    const database = getDatabaseStatus();

    if (!ready) {
      return res.status(503).json({
        success: false,
        message: 'Service is not ready',
        data: {
          status: 'not_ready',
          database,
        },
        requestId: req.id ?? null,
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        status: 'ready',
        database,
      },
      requestId: req.id ?? null,
    });
  };

  return {
    getHealth,
    getReady,
  };
};
