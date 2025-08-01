import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { RekognitionClient, CompareFacesCommand } from '@aws-sdk/client-rekognition';
import { v4 as uuidv4 } from 'uuid';
import * as Joi from 'joi';
import * as moment from 'moment';
import * as QRCode from 'qrcode';

// Initialize AWS clients
const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);
const snsClient = new SNSClient({});
const rekognitionClient = new RekognitionClient({});

// Environment variables
const PATIENTS_TABLE = process.env.PATIENTS_TABLE!;
const USERS_TABLE = process.env.USERS_TABLE!;
const AUDIT_TABLE = process.env.AUDIT_TABLE!;
const NOTIFICATION_TOPIC_ARN = process.env.NOTIFICATION_TOPIC_ARN!;
const ENVIRONMENT = process.env.ENVIRONMENT!;

// Validation schema for patient registration
const patientSchema = Joi.object({
  firstName: Joi.string().required().min(2).max(50),
  lastName: Joi.string().required().min(2).max(50),
  dateOfBirth: Joi.string().required().isoDate(),
  gender: Joi.string().required().valid('male', 'female', 'other'),
  phoneNumber: Joi.string().required().pattern(/^\+?[1-9]\d{1,14}$/),
  email: Joi.string().email().optional(),
  nationalId: Joi.string().required().min(5).max(20),
  address: Joi.object({
    street: Joi.string().required(),
    city: Joi.string().required(),
    state: Joi.string().required(),
    postalCode: Joi.string().optional(),
    country: Joi.string().required().default('Ethiopia'),
  }).required(),
  emergencyContact: Joi.object({
    name: Joi.string().required(),
    relationship: Joi.string().required(),
    phoneNumber: Joi.string().required(),
  }).required(),
  medicalHistory: Joi.array().items(
    Joi.object({
      condition: Joi.string().required(),
      diagnosis: Joi.string().required(),
      treatment: Joi.string().required(),
      date: Joi.string().isoDate().required(),
    })
  ).optional(),
  allergies: Joi.array().items(Joi.string()).optional(),
  bloodType: Joi.string().valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-').optional(),
  hospitalId: Joi.string().required(),
  registeredBy: Joi.string().required(),
  photoUrl: Joi.string().uri().optional(),
  existingPhotoUrl: Joi.string().uri().optional(),
});

interface PatientData {
  patientId: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  phoneNumber: string;
  email?: string;
  nationalId: string;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode?: string;
    country: string;
  };
  emergencyContact: {
    name: string;
    relationship: string;
    phoneNumber: string;
  };
  medicalHistory?: Array<{
    condition: string;
    diagnosis: string;
    treatment: string;
    date: string;
  }>;
  allergies?: string[];
  bloodType?: string;
  hospitalId: string;
  registeredBy: string;
  photoUrl?: string;
  existingPhotoUrl?: string;
  registrationDate: string;
  lastUpdated: string;
  status: string;
  qrCode?: string;
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    console.log('Patient registration event:', JSON.stringify(event, null, 2));

    // Parse request body
    const requestBody = JSON.parse(event.body || '{}');
    const httpMethod = event.httpMethod;

    // Handle different HTTP methods
    switch (httpMethod) {
      case 'POST':
        return await registerPatient(requestBody);
      case 'PUT':
        return await updatePatient(event.pathParameters?.patientId, requestBody);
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
    console.error('Error in patient registration:', error);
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

async function registerPatient(requestBody: any): Promise<APIGatewayProxyResult> {
  try {
    // Validate request body
    const { error, value } = patientSchema.validate(requestBody);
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

    // Check for duplicate patient
    const duplicateCheck = await checkForDuplicates(value.nationalId, value.phoneNumber);
    if (duplicateCheck.exists) {
      return {
        statusCode: 409,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({ 
          error: 'Patient already exists', 
          existingPatientId: duplicateCheck.patientId 
        }),
      };
    }

    // Generate patient ID
    const patientId = generatePatientId(value.hospitalId);

    // Verify user exists and has permission
    const user = await verifyUser(value.registeredBy, value.hospitalId);
    if (!user) {
      return {
        statusCode: 403,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({ error: 'Unauthorized user' }),
      };
    }

    // Perform facial recognition if photos provided
    let faceMatchScore = null;
    if (value.photoUrl && value.existingPhotoUrl) {
      faceMatchScore = await performFacialRecognition(value.photoUrl, value.existingPhotoUrl);
    }

    // Generate QR code
    const qrCodeData = await generateQRCode(patientId);

    // Prepare patient data
    const now = moment().toISOString();
    const patientData: PatientData = {
      patientId,
      ...value,
      registrationDate: now,
      lastUpdated: now,
      status: 'active',
      qrCode: qrCodeData,
    };

    // Store patient data in DynamoDB
    await docClient.send(new PutCommand({
      TableName: PATIENTS_TABLE,
      Item: patientData,
    }));

    // Log audit trail
    await logAuditTrail({
      action: 'PATIENT_REGISTERED',
      userId: value.registeredBy,
      resourceId: patientId,
      details: {
        patientName: `${value.firstName} ${value.lastName}`,
        hospitalId: value.hospitalId,
        faceMatchScore,
      },
    });

    // Send notification
    await sendNotification({
      subject: 'New Patient Registered',
      message: `Patient ${value.firstName} ${value.lastName} has been registered successfully. Patient ID: ${patientId}`,
      priority: 'normal',
    });

    return {
      statusCode: 201,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({
        message: 'Patient registered successfully',
        patientId,
        qrCode: qrCodeData,
        faceMatchScore,
      }),
    };
  } catch (error) {
    console.error('Error registering patient:', error);
    throw error;
  }
}

async function updatePatient(patientId: string | undefined, requestBody: any): Promise<APIGatewayProxyResult> {
  if (!patientId) {
    return {
      statusCode: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify({ error: 'Patient ID is required' }),
    };
  }

  try {
    // Validate request body
    const { error, value } = patientSchema.validate(requestBody);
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

    // Check if patient exists
    const existingPatient = await docClient.send(new GetCommand({
      TableName: PATIENTS_TABLE,
      Key: { patientId, hospitalId: value.hospitalId },
    }));

    if (!existingPatient.Item) {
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

    // Update patient data
    const updatedPatientData: PatientData = {
      ...existingPatient.Item as PatientData,
      ...value,
      lastUpdated: moment().toISOString(),
    };

    await docClient.send(new PutCommand({
      TableName: PATIENTS_TABLE,
      Item: updatedPatientData,
    }));

    // Log audit trail
    await logAuditTrail({
      action: 'PATIENT_UPDATED',
      userId: value.registeredBy,
      resourceId: patientId,
      details: {
        patientName: `${value.firstName} ${value.lastName}`,
        hospitalId: value.hospitalId,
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
        message: 'Patient updated successfully',
        patientId,
      }),
    };
  } catch (error) {
    console.error('Error updating patient:', error);
    throw error;
  }
}

async function checkForDuplicates(nationalId: string, phoneNumber: string): Promise<{ exists: boolean; patientId?: string }> {
  try {
    // Check by national ID
    const nationalIdResult = await docClient.send(new QueryCommand({
      TableName: PATIENTS_TABLE,
      IndexName: 'NationalIdIndex',
      KeyConditionExpression: 'nationalId = :nationalId',
      ExpressionAttributeValues: {
        ':nationalId': nationalId,
      },
    }));

    if (nationalIdResult.Items && nationalIdResult.Items.length > 0) {
      return { exists: true, patientId: nationalIdResult.Items[0].patientId };
    }

    // Check by phone number
    const phoneResult = await docClient.send(new QueryCommand({
      TableName: PATIENTS_TABLE,
      IndexName: 'PhoneNumberIndex',
      KeyConditionExpression: 'phoneNumber = :phoneNumber',
      ExpressionAttributeValues: {
        ':phoneNumber': phoneNumber,
      },
    }));

    if (phoneResult.Items && phoneResult.Items.length > 0) {
      return { exists: true, patientId: phoneResult.Items[0].patientId };
    }

    return { exists: false };
  } catch (error) {
    console.error('Error checking for duplicates:', error);
    throw error;
  }
}

async function verifyUser(userId: string, hospitalId: string): Promise<any> {
  try {
    const result = await docClient.send(new GetCommand({
      TableName: USERS_TABLE,
      Key: { userId },
    }));

    const user = result.Item;
    if (!user || user.hospitalId !== hospitalId) {
      return null;
    }

    return user;
  } catch (error) {
    console.error('Error verifying user:', error);
    throw error;
  }
}

async function performFacialRecognition(photoUrl1: string, photoUrl2: string): Promise<number | null> {
  try {
    const response = await rekognitionClient.send(new CompareFacesCommand({
      SourceImage: { S3Object: { Bucket: photoUrl1.split('/')[2], Key: photoUrl1.split('/').slice(3).join('/') } },
      TargetImage: { S3Object: { Bucket: photoUrl2.split('/')[2], Key: photoUrl2.split('/').slice(3).join('/') } },
      SimilarityThreshold: 90,
    }));

    if (response.FaceMatches && response.FaceMatches.length > 0) {
      return response.FaceMatches[0].Similarity || 0;
    }

    return null;
  } catch (error) {
    console.error('Error performing facial recognition:', error);
    return null;
  }
}

async function generateQRCode(patientId: string): Promise<string> {
  try {
    const qrData = {
      patientId,
      timestamp: moment().toISOString(),
      system: 'SPRS',
    };

    const qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(qrData));
    return qrCodeDataUrl;
  } catch (error) {
    console.error('Error generating QR code:', error);
    throw error;
  }
}

function generatePatientId(hospitalId: string): string {
  const timestamp = moment().format('YYYYMMDDHHmmss');
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${hospitalId}-${timestamp}-${random}`;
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