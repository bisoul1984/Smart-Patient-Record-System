import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { TextractClient, DetectDocumentTextCommand, AnalyzeDocumentCommand } from '@aws-sdk/client-textract';
import { ComprehendMedicalClient, DetectEntitiesCommand, DetectPHICommand } from '@aws-sdk/client-comprehendmedical';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { v4 as uuidv4 } from 'uuid';
import * as moment from 'moment';
import * as Joi from 'joi';

// Initialize AWS clients
const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);
const s3Client = new S3Client({});
const textractClient = new TextractClient({});
const comprehendMedicalClient = new ComprehendMedicalClient({});
const snsClient = new SNSClient({});

// Environment variables
const DOCUMENTS_TABLE = process.env.DOCUMENTS_TABLE!;
const PATIENTS_TABLE = process.env.PATIENTS_TABLE!;
const DOCUMENTS_BUCKET = process.env.DOCUMENTS_BUCKET!;
const NOTIFICATION_TOPIC_ARN = process.env.NOTIFICATION_TOPIC_ARN!;
const ENVIRONMENT = process.env.ENVIRONMENT!;

// Validation schema for document upload
const documentSchema = Joi.object({
  patientId: Joi.string().required(),
  documentType: Joi.string().required().valid(
    'medical_card',
    'prescription',
    'lab_report',
    'xray',
    'discharge_summary',
    'consultation_note',
    'vaccination_record',
    'other'
  ),
  fileName: Joi.string().required(),
  fileSize: Joi.number().required().max(10 * 1024 * 1024), // 10MB max
  uploadedBy: Joi.string().required(),
  hospitalId: Joi.string().required(),
  description: Joi.string().optional(),
  tags: Joi.array().items(Joi.string()).optional(),
});

interface DocumentData {
  documentId: string;
  patientId: string;
  documentType: string;
  fileName: string;
  fileSize: number;
  s3Key: string;
  s3Url: string;
  uploadedBy: string;
  hospitalId: string;
  description?: string;
  tags?: string[];
  uploadDate: string;
  lastUpdated: string;
  status: string;
  processingStatus: string;
  ocrText?: string;
  extractedEntities?: any[];
  phiEntities?: any[];
  confidence: number;
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    console.log('Document processing event:', JSON.stringify(event, null, 2));

    const httpMethod = event.httpMethod;
    const pathParams = event.pathParameters || {};

    // Handle different HTTP methods
    switch (httpMethod) {
      case 'POST':
        return await uploadDocument(event);
      case 'GET':
        return await getDocument(pathParams.documentId);
      case 'DELETE':
        return await deleteDocument(pathParams.documentId);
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
    console.error('Error in document processing:', error);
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

async function uploadDocument(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    // Parse multipart form data
    const requestBody = JSON.parse(event.body || '{}');
    
    // Validate request body
    const { error, value } = documentSchema.validate(requestBody);
    if (error) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({ error: 'Validation error', details: error.details }),
      };
    }

    // Verify patient exists
    const patient = await verifyPatient(value.patientId, value.hospitalId);
    if (!patient) {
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

    // Generate document ID and S3 key
    const documentId = uuidv4();
    const s3Key = `documents/${value.hospitalId}/${value.patientId}/${documentId}/${value.fileName}`;
    const s3Url = `https://${DOCUMENTS_BUCKET}.s3.amazonaws.com/${s3Key}`;

    // Prepare document data
    const now = moment().toISOString();
    const documentData: DocumentData = {
      documentId,
      patientId: value.patientId,
      documentType: value.documentType,
      fileName: value.fileName,
      fileSize: value.fileSize,
      s3Key,
      s3Url,
      uploadedBy: value.uploadedBy,
      hospitalId: value.hospitalId,
      description: value.description,
      tags: value.tags,
      uploadDate: now,
      lastUpdated: now,
      status: 'active',
      processingStatus: 'pending',
      confidence: 0,
    };

    // Store document metadata in DynamoDB
    await docClient.send(new PutCommand({
      TableName: DOCUMENTS_TABLE,
      Item: documentData,
    }));

    // Process document asynchronously
    await processDocumentAsync(documentData);

    return {
      statusCode: 201,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({
        message: 'Document uploaded successfully',
        documentId,
        s3Url,
        processingStatus: 'pending',
      }),
    };
  } catch (error) {
    console.error('Error uploading document:', error);
    throw error;
  }
}

async function processDocumentAsync(documentData: DocumentData): Promise<void> {
  try {
    // Update processing status
    await docClient.send(new PutCommand({
      TableName: DOCUMENTS_TABLE,
      Item: {
        ...documentData,
        processingStatus: 'processing',
        lastUpdated: moment().toISOString(),
      },
    }));

    // Perform OCR using Textract
    const ocrResult = await performOCR(documentData.s3Key);
    
    // Extract medical entities using Comprehend Medical
    const medicalEntities = await extractMedicalEntities(ocrResult.text);
    
    // Extract PHI entities
    const phiEntities = await extractPHIEntities(ocrResult.text);

    // Calculate confidence score
    const confidence = calculateConfidence(ocrResult, medicalEntities, phiEntities);

    // Update document with processing results
    const updatedDocument = {
      ...documentData,
      processingStatus: 'completed',
      ocrText: ocrResult.text,
      extractedEntities: medicalEntities,
      phiEntities: phiEntities,
      confidence,
      lastUpdated: moment().toISOString(),
    };

    await docClient.send(new PutCommand({
      TableName: DOCUMENTS_TABLE,
      Item: updatedDocument,
    }));

    // Send notification
    await sendNotification({
      subject: 'Document Processing Completed',
      message: `Document ${documentData.fileName} has been processed successfully. Confidence: ${confidence}%`,
      priority: 'normal',
    });

  } catch (error) {
    console.error('Error processing document:', error);
    
    // Update processing status to failed
    await docClient.send(new PutCommand({
      TableName: DOCUMENTS_TABLE,
      Item: {
        ...documentData,
        processingStatus: 'failed',
        lastUpdated: moment().toISOString(),
      },
    }));

    // Send error notification
    await sendNotification({
      subject: 'Document Processing Failed',
      message: `Document ${documentData.fileName} processing failed: ${error}`,
      priority: 'high',
    });
  }
}

async function performOCR(s3Key: string): Promise<{ text: string; confidence: number }> {
  try {
    // Use Textract to extract text
    const textractResponse = await textractClient.send(new DetectDocumentTextCommand({
      Document: {
        S3Object: {
          Bucket: DOCUMENTS_BUCKET,
          Name: s3Key,
        },
      },
    }));

    let extractedText = '';
    let totalConfidence = 0;
    let blockCount = 0;

    if (textractResponse.Blocks) {
      for (const block of textractResponse.Blocks) {
        if (block.BlockType === 'LINE' && block.Text) {
          extractedText += block.Text + '\n';
          if (block.Confidence) {
            totalConfidence += block.Confidence;
            blockCount++;
          }
        }
      }
    }

    const averageConfidence = blockCount > 0 ? totalConfidence / blockCount : 0;

    return {
      text: extractedText.trim(),
      confidence: averageConfidence,
    };
  } catch (error) {
    console.error('Error performing OCR:', error);
    throw error;
  }
}

async function extractMedicalEntities(text: string): Promise<any[]> {
  try {
    if (!text || text.length < 10) {
      return [];
    }

    const response = await comprehendMedicalClient.send(new DetectEntitiesCommand({
      Text: text,
    }));

    return response.Entities?.map(entity => ({
      text: entity.Text,
      type: entity.Type,
      category: entity.Category,
      confidence: entity.Score,
      beginOffset: entity.BeginOffset,
      endOffset: entity.EndOffset,
    })) || [];
  } catch (error) {
    console.error('Error extracting medical entities:', error);
    return [];
  }
}

async function extractPHIEntities(text: string): Promise<any[]> {
  try {
    if (!text || text.length < 10) {
      return [];
    }

    const response = await comprehendMedicalClient.send(new DetectPHICommand({
      Text: text,
    }));

    return response.Entities?.map(entity => ({
      text: entity.Text,
      type: entity.Type,
      confidence: entity.Score,
      beginOffset: entity.BeginOffset,
      endOffset: entity.EndOffset,
    })) || [];
  } catch (error) {
    console.error('Error extracting PHI entities:', error);
    return [];
  }
}

function calculateConfidence(ocrResult: any, medicalEntities: any[], phiEntities: any[]): number {
  let confidence = ocrResult.confidence || 0;
  
  // Boost confidence if medical entities are found
  if (medicalEntities.length > 0) {
    confidence += Math.min(20, medicalEntities.length * 2);
  }
  
  // Boost confidence if PHI entities are found (indicates medical document)
  if (phiEntities.length > 0) {
    confidence += Math.min(10, phiEntities.length);
  }
  
  return Math.min(100, confidence);
}

async function getDocument(documentId: string | undefined): Promise<APIGatewayProxyResult> {
  if (!documentId) {
    return {
      statusCode: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({ error: 'Document ID is required' }),
    };
  }

  try {
    const result = await docClient.send(new GetCommand({
      TableName: DOCUMENTS_TABLE,
      Key: { documentId },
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
        body: JSON.stringify({ error: 'Document not found' }),
      };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({
        document: result.Item,
      }),
    };
  } catch (error) {
    console.error('Error getting document:', error);
    throw error;
  }
}

async function deleteDocument(documentId: string | undefined): Promise<APIGatewayProxyResult> {
  if (!documentId) {
    return {
      statusCode: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({ error: 'Document ID is required' }),
    };
  }

  try {
    // Get document details first
    const document = await docClient.send(new GetCommand({
      TableName: DOCUMENTS_TABLE,
      Key: { documentId },
    }));

    if (!document.Item) {
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({ error: 'Document not found' }),
      };
    }

    // Delete from S3
    await s3Client.send(new DeleteObjectCommand({
      Bucket: DOCUMENTS_BUCKET,
      Key: document.Item.s3Key,
    }));

    // Delete from DynamoDB
    await docClient.send(new DeleteCommand({
      TableName: DOCUMENTS_TABLE,
      Key: { documentId },
    }));

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({
        message: 'Document deleted successfully',
      }),
    };
  } catch (error) {
    console.error('Error deleting document:', error);
    throw error;
  }
}

async function verifyPatient(patientId: string, hospitalId: string): Promise<any> {
  try {
    const result = await docClient.send(new GetCommand({
      TableName: PATIENTS_TABLE,
      Key: { patientId, hospitalId },
    }));

    return result.Item;
  } catch (error) {
    console.error('Error verifying patient:', error);
    throw error;
  }
}

async function sendNotification(notificationData: {
  subject: string;
  message: string;
  priority: string;
}): Promise<void> {
  try {
    await snsClient.send(new PublishCommand({
      TopicArn: NOTIFICATION_TOPIC_ARN,
      Subject: notificationData.subject,
      Message: JSON.stringify({
        message: notificationData.message,
        priority: notificationData.priority,
        timestamp: moment().toISOString(),
        environment: ENVIRONMENT,
      }),
    }));
  } catch (error) {
    console.error('Error sending notification:', error);
  }
}