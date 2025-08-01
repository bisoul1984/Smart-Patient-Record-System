import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { OpenSearchClient, SearchCommand } from '@aws-sdk/client-opensearch';
import * as moment from 'moment';

// Initialize AWS clients
const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);
const openSearchClient = new OpenSearchClient({});

// Environment variables
const PATIENTS_TABLE = process.env.PATIENTS_TABLE!;
const OPENSEARCH_ENDPOINT = process.env.OPENSEARCH_ENDPOINT!;
const AUDIT_TABLE = process.env.AUDIT_TABLE!;
const ENVIRONMENT = process.env.ENVIRONMENT!;

interface SearchParams {
  query?: string;
  patientId?: string;
  nationalId?: string;
  phoneNumber?: string;
  firstName?: string;
  lastName?: string;
  hospitalId?: string;
  limit?: number;
  offset?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

interface SearchResult {
  patients: any[];
  total: number;
  hasMore: boolean;
  searchTime: number;
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    console.log('Patient search event:', JSON.stringify(event, null, 2));

    const httpMethod = event.httpMethod;
    const queryParams = event.queryStringParameters || {};
    const pathParams = event.pathParameters || {};

    // Handle different HTTP methods
    switch (httpMethod) {
      case 'GET':
        if (pathParams.patientId) {
          return await getPatientById(pathParams.patientId, queryParams.hospitalId);
        } else {
          return await searchPatients(queryParams);
        }
      default:
        return {
          statusCode: 405,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
          },
          body: JSON.stringify({ error: 'Method not allowed' }),
        };
    }
  } catch (error) {
    console.error('Error in patient search:', error);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};

async function getPatientById(patientId: string, hospitalId?: string): Promise<APIGatewayProxyResult> {
  try {
    if (!hospitalId) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({ error: 'Hospital ID is required' }),
      };
    }

    const result = await docClient.send(new GetCommand({
      TableName: PATIENTS_TABLE,
      Key: { patientId, hospitalId },
    }));

    if (!result.Item) {
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({ error: 'Patient not found' }),
      };
    }

    // Log audit trail
    await logAuditTrail({
      action: 'PATIENT_VIEWED',
      userId: 'system',
      resourceId: patientId,
      details: {
        patientName: `${result.Item.firstName} ${result.Item.lastName}`,
        hospitalId,
      },
    });

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({
        patient: result.Item,
      }),
    };
  } catch (error) {
    console.error('Error getting patient by ID:', error);
    throw error;
  }
}

async function searchPatients(params: any): Promise<APIGatewayProxyResult> {
  try {
    const searchParams: SearchParams = {
      query: params.query,
      patientId: params.patientId,
      nationalId: params.nationalId,
      phoneNumber: params.phoneNumber,
      firstName: params.firstName,
      lastName: params.lastName,
      hospitalId: params.hospitalId,
      limit: parseInt(params.limit) || 20,
      offset: parseInt(params.offset) || 0,
      sortBy: params.sortBy || 'registrationDate',
      sortOrder: (params.sortOrder as 'asc' | 'desc') || 'desc',
    };

    const startTime = Date.now();
    let searchResult: SearchResult;

    // Determine search strategy
    if (searchParams.query) {
      // Full-text search using OpenSearch
      searchResult = await performOpenSearch(searchParams);
    } else if (searchParams.nationalId || searchParams.phoneNumber) {
      // Exact match using DynamoDB indexes
      searchResult = await performExactSearch(searchParams);
    } else {
      // General search using DynamoDB
      searchResult = await performGeneralSearch(searchParams);
    }

    const searchTime = Date.now() - startTime;

    // Log audit trail
    await logAuditTrail({
      action: 'PATIENT_SEARCH',
      userId: 'system',
      resourceId: 'search',
      details: {
        searchParams,
        resultCount: searchResult.patients.length,
        searchTime,
      },
    });

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({
        patients: searchResult.patients,
        total: searchResult.total,
        hasMore: searchResult.hasMore,
        searchTime,
        searchParams,
      }),
    };
  } catch (error) {
    console.error('Error searching patients:', error);
    throw error;
  }
}

async function performOpenSearch(params: SearchParams): Promise<SearchResult> {
  try {
    const searchQuery = {
      size: params.limit,
      from: params.offset,
      query: {
        bool: {
          must: [
            {
              multi_match: {
                query: params.query,
                fields: ['firstName^2', 'lastName^2', 'nationalId', 'phoneNumber', 'email'],
                type: 'best_fields',
                fuzziness: 'AUTO',
              },
            },
          ],
          filter: params.hospitalId ? [{ term: { hospitalId: params.hospitalId } }] : [],
        },
      },
      sort: [
        { [params.sortBy!]: { order: params.sortOrder } },
        { _score: { order: 'desc' } },
      ],
    };

    const response = await openSearchClient.send(new SearchCommand({
      index: 'patients',
      body: searchQuery,
    }));

    const hits = response.body?.hits?.hits || [];
    const total = response.body?.hits?.total?.value || 0;

    const patients = hits.map((hit: any) => ({
      ...hit._source,
      score: hit._score,
    }));

    return {
      patients,
      total,
      hasMore: params.offset! + params.limit! < total,
      searchTime: 0,
    };
  } catch (error) {
    console.error('Error performing OpenSearch:', error);
    // Fallback to DynamoDB search
    return await performGeneralSearch(params);
  }
}

async function performExactSearch(params: SearchParams): Promise<SearchResult> {
  try {
    let result;
    let indexName = '';
    let keyConditionExpression = '';
    let expressionAttributeValues: any = {};

    if (params.nationalId) {
      indexName = 'NationalIdIndex';
      keyConditionExpression = 'nationalId = :nationalId';
      expressionAttributeValues = { ':nationalId': params.nationalId };
    } else if (params.phoneNumber) {
      indexName = 'PhoneNumberIndex';
      keyConditionExpression = 'phoneNumber = :phoneNumber';
      expressionAttributeValues = { ':phoneNumber': params.phoneNumber };
    }

    if (params.hospitalId) {
      keyConditionExpression += ' AND hospitalId = :hospitalId';
      expressionAttributeValues[':hospitalId'] = params.hospitalId;
    }

    result = await docClient.send(new QueryCommand({
      TableName: PATIENTS_TABLE,
      IndexName: indexName,
      KeyConditionExpression: keyConditionExpression,
      ExpressionAttributeValues: expressionAttributeValues,
      Limit: params.limit,
    }));

    return {
      patients: result.Items || [],
      total: result.Count || 0,
      hasMore: !!result.LastEvaluatedKey,
      searchTime: 0,
    };
  } catch (error) {
    console.error('Error performing exact search:', error);
    throw error;
  }
}

async function performGeneralSearch(params: SearchParams): Promise<SearchResult> {
  try {
    let filterExpression = '';
    let expressionAttributeValues: any = {};
    let expressionAttributeNames: any = {};

    // Build filter expression
    const filters = [];

    if (params.hospitalId) {
      filters.push('#hospitalId = :hospitalId');
      expressionAttributeNames['#hospitalId'] = 'hospitalId';
      expressionAttributeValues[':hospitalId'] = params.hospitalId;
    }

    if (params.firstName) {
      filters.push('contains(#firstName, :firstName)');
      expressionAttributeNames['#firstName'] = 'firstName';
      expressionAttributeValues[':firstName'] = params.firstName;
    }

    if (params.lastName) {
      filters.push('contains(#lastName, :lastName)');
      expressionAttributeNames['#lastName'] = 'lastName';
      expressionAttributeValues[':lastName'] = params.lastName;
    }

    if (filters.length > 0) {
      filterExpression = filters.join(' AND ');
    }

    const scanParams: any = {
      TableName: PATIENTS_TABLE,
      Limit: params.limit,
    };

    if (filterExpression) {
      scanParams.FilterExpression = filterExpression;
      scanParams.ExpressionAttributeValues = expressionAttributeValues;
      scanParams.ExpressionAttributeNames = expressionAttributeNames;
    }

    if (params.offset > 0) {
      // For pagination, we need to scan and skip
      // This is not efficient for large datasets, but works for small to medium
      const allResults = await docClient.send(new ScanCommand({
        TableName: PATIENTS_TABLE,
        FilterExpression: filterExpression,
        ExpressionAttributeValues: expressionAttributeValues,
        ExpressionAttributeNames: expressionAttributeNames,
      }));

      const items = allResults.Items || [];
      const sortedItems = items.sort((a: any, b: any) => {
        const aValue = a[params.sortBy!];
        const bValue = b[params.sortBy!];
        if (params.sortOrder === 'asc') {
          return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
        } else {
          return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
        }
      });

      const startIndex = params.offset;
      const endIndex = startIndex + params.limit!;
      const paginatedItems = sortedItems.slice(startIndex, endIndex);

      return {
        patients: paginatedItems,
        total: items.length,
        hasMore: endIndex < items.length,
        searchTime: 0,
      };
    } else {
      const result = await docClient.send(new ScanCommand(scanParams));

      const items = result.Items || [];
      const sortedItems = items.sort((a: any, b: any) => {
        const aValue = a[params.sortBy!];
        const bValue = b[params.sortBy!];
        if (params.sortOrder === 'asc') {
          return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
        } else {
          return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
        }
      });

      return {
        patients: sortedItems,
        total: result.Count || 0,
        hasMore: !!result.LastEvaluatedKey,
        searchTime: 0,
      };
    }
  } catch (error) {
    console.error('Error performing general search:', error);
    throw error;
  }
}

async function logAuditTrail(auditData: {
  action: string;
  userId: string;
  resourceId: string;
  details: any;
}): Promise<void> {
  try {
    const auditRecord = {
      timestamp: moment().toISOString(),
      userId: auditData.userId,
      action: auditData.action,
      resourceId: auditData.resourceId,
      details: auditData.details,
      environment: ENVIRONMENT,
    };

    await docClient.send(new PutCommand({
      TableName: AUDIT_TABLE,
      Item: auditRecord,
    }));
  } catch (error) {
    console.error('Error logging audit trail:', error);
  }
}