import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import * as moment from 'moment';

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const healthStatus = {
      status: 'healthy',
      timestamp: moment().toISOString(),
      environment: process.env.ENVIRONMENT || 'unknown',
      version: '1.0.0',
      services: {
        lambda: 'operational',
        dynamodb: 'operational',
        s3: 'operational',
        textract: 'operational',
        comprehendMedical: 'operational',
        rekognition: 'operational',
        sns: 'operational',
        opensearch: 'operational',
      },
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    };

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify(healthStatus),
    };
  } catch (error) {
    console.error('Health check error:', error);
    
    const errorStatus = {
      status: 'unhealthy',
      timestamp: moment().toISOString(),
      environment: process.env.ENVIRONMENT || 'unknown',
      error: error instanceof Error ? error.message : 'Unknown error',
    };

    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify(errorStatus),
    };
  }
};