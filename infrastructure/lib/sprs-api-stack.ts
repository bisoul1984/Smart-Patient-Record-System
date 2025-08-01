import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as path from 'path';

export interface SprsApiStackProps extends cdk.StackProps {
  projectConfig: {
    projectName: string;
    environment: string;
    domainName: string;
    maxAzs: number;
  };
}

export class SprsApiStack extends cdk.Stack {
  public readonly api: apigateway.RestApi;
  public readonly patientRegistrationFunction: lambdaNodejs.NodejsFunction;
  public readonly patientSearchFunction: lambdaNodejs.NodejsFunction;
  public readonly documentProcessingFunction: lambdaNodejs.NodejsFunction;
  public readonly userManagementFunction: lambdaNodejs.NodejsFunction;
  public readonly notificationTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: SprsApiStackProps) {
    super(scope, id, props);

    const { projectConfig } = props;

    // SNS Topic for notifications
    this.notificationTopic = new sns.Topic(this, 'SprsNotificationTopic', {
      topicName: `${projectConfig.projectName}-${projectConfig.environment}-notifications`,
      displayName: 'SPRS Notifications',
    });

    // Add email subscription (replace with actual email)
    this.notificationTopic.addSubscription(
      new subscriptions.EmailSubscription('admin@sprs.local')
    );

    // CloudWatch Log Group for Lambda functions
    const lambdaLogGroup = new logs.LogGroup(this, 'SprsLambdaLogGroup', {
      logGroupName: `/aws/lambda/${projectConfig.projectName}-${projectConfig.environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Patient Registration Lambda Function
    this.patientRegistrationFunction = new lambdaNodejs.NodejsFunction(this, 'SprsPatientRegistrationFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-patient-registration`,
      entry: path.join(__dirname, '../../backend/src/functions/patient-registration.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: {
        PATIENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
        USERS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-users`,
        AUDIT_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-audit`,
        NOTIFICATION_TOPIC_ARN: this.notificationTopic.topicArn,
        ENVIRONMENT: projectConfig.environment,
      },
      logGroup: lambdaLogGroup,
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // Patient Search Lambda Function
    this.patientSearchFunction = new lambdaNodejs.NodejsFunction(this, 'SprsPatientSearchFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-patient-search`,
      entry: path.join(__dirname, '../../backend/src/functions/patient-search.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: {
        PATIENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
        OPENSEARCH_ENDPOINT: `https://${projectConfig.projectName}-${projectConfig.environment}-search.${this.region}.es.amazonaws.com`,
        AUDIT_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-audit`,
        ENVIRONMENT: projectConfig.environment,
      },
      logGroup: lambdaLogGroup,
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // Document Processing Lambda Function
    this.documentProcessingFunction = new lambdaNodejs.NodejsFunction(this, 'SprsDocumentProcessingFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-document-processing`,
      entry: path.join(__dirname, '../../backend/src/functions/document-processing.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.seconds(60),
      memorySize: 1024,
      environment: {
        DOCUMENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-documents`,
        PATIENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
        DOCUMENTS_BUCKET: `${projectConfig.projectName}-${projectConfig.environment}-documents-${this.account}`,
        NOTIFICATION_TOPIC_ARN: this.notificationTopic.topicArn,
        ENVIRONMENT: projectConfig.environment,
      },
      logGroup: lambdaLogGroup,
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // User Management Lambda Function
    this.userManagementFunction = new lambdaNodejs.NodejsFunction(this, 'SprsUserManagementFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-user-management`,
      entry: path.join(__dirname, '../../backend/src/functions/user-management.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: {
        USERS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-users`,
        AUDIT_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-audit`,
        USER_POOL_ID: `${projectConfig.projectName}-${projectConfig.environment}-users`,
        ENVIRONMENT: projectConfig.environment,
      },
      logGroup: lambdaLogGroup,
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // API Gateway
    this.api = new apigateway.RestApi(this, 'SprsApi', {
      restApiName: `${projectConfig.projectName}-${projectConfig.environment}-api`,
      description: 'SPRS API Gateway',
      defaultCorsPreflightOptions: {
        allowOrigins: [
          `https://${projectConfig.domainName}`,
          'http://localhost:3000',
        ],
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: [
          'Content-Type',
          'Authorization',
          'X-Amz-Date',
          'X-Api-Key',
          'X-Amz-Security-Token',
        ],
        allowCredentials: true,
      },
      deployOptions: {
        stageName: projectConfig.environment,
        loggingLevel: apigateway.MethodLoggingLevel.INFO,
        dataTraceEnabled: true,
        metricsEnabled: true,
      },
    });

    // API Resources and Methods
    const patients = this.api.root.addResource('patients');
    const patientId = patients.addResource('{patientId}');
    const documents = this.api.root.addResource('documents');
    const documentId = documents.addResource('{documentId}');
    const users = this.api.root.addResource('users');
    const userId = users.addResource('{userId}');
    const search = this.api.root.addResource('search');
    const health = this.api.root.addResource('health');

    // Patient endpoints
    patients.addMethod('POST', new apigateway.LambdaIntegration(this.patientRegistrationFunction));
    patients.addMethod('GET', new apigateway.LambdaIntegration(this.patientSearchFunction));
    patientId.addMethod('GET', new apigateway.LambdaIntegration(this.patientSearchFunction));
    patientId.addMethod('PUT', new apigateway.LambdaIntegration(this.patientRegistrationFunction));

    // Document endpoints
    documents.addMethod('POST', new apigateway.LambdaIntegration(this.documentProcessingFunction));
    documentId.addMethod('GET', new apigateway.LambdaIntegration(this.documentProcessingFunction));
    documentId.addMethod('DELETE', new apigateway.LambdaIntegration(this.documentProcessingFunction));

    // User endpoints
    users.addMethod('POST', new apigateway.LambdaIntegration(this.userManagementFunction));
    users.addMethod('GET', new apigateway.LambdaIntegration(this.userManagementFunction));
    userId.addMethod('GET', new apigateway.LambdaIntegration(this.userManagementFunction));
    userId.addMethod('PUT', new apigateway.LambdaIntegration(this.userManagementFunction));
    userId.addMethod('DELETE', new apigateway.LambdaIntegration(this.userManagementFunction));

    // Search endpoint
    search.addMethod('GET', new apigateway.LambdaIntegration(this.patientSearchFunction));

    // Health check endpoint
    health.addMethod('GET', new apigateway.LambdaIntegration(
      new lambdaNodejs.NodejsFunction(this, 'SprsHealthCheckFunction', {
        functionName: `${projectConfig.projectName}-${projectConfig.environment}-health-check`,
        entry: path.join(__dirname, '../../backend/src/functions/health-check.ts'),
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_18_X,
        timeout: cdk.Duration.seconds(10),
        memorySize: 128,
        environment: {
          ENVIRONMENT: projectConfig.environment,
        },
        logGroup: lambdaLogGroup,
        bundling: {
          minify: true,
          sourceMap: true,
          target: 'es2020',
        },
      })
    ));

    // Usage Plan
    const usagePlan = this.api.addUsagePlan('SprsUsagePlan', {
      name: `${projectConfig.projectName}-${projectConfig.environment}-usage-plan`,
      description: 'SPRS API Usage Plan',
      throttle: {
        rateLimit: 1000,
        burstLimit: 2000,
      },
      quota: {
        limit: 100000,
        period: apigateway.Period.MONTH,
      },
    });

    usagePlan.addApiStage({
      stage: this.api.deploymentStage,
    });

    // Outputs
    new cdk.CfnOutput(this, 'ApiGatewayUrl', {
      value: this.api.url,
      description: 'API Gateway URL',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-api-gateway-url`,
    });

    new cdk.CfnOutput(this, 'ApiGatewayId', {
      value: this.api.restApiId,
      description: 'API Gateway ID',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-api-gateway-id`,
    });

    new cdk.CfnOutput(this, 'NotificationTopicArn', {
      value: this.notificationTopic.topicArn,
      description: 'SNS Notification Topic ARN',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-notification-topic-arn`,
    });

    new cdk.CfnOutput(this, 'NotificationTopicName', {
      value: this.notificationTopic.topicName,
      description: 'SNS Notification Topic Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-notification-topic-name`,
    });
  }
}