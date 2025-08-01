import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as logs from 'aws-cdk-lib/aws-logs';

export interface SprsSecurityStackProps extends cdk.StackProps {
  projectConfig: {
    projectName: string;
    environment: string;
    domainName: string;
    maxAzs: number;
  };
}

export class SprsSecurityStack extends cdk.Stack {
  public readonly encryptionKey: kms.Key;
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;
  public readonly lambdaExecutionRole: iam.Role;
  public readonly apiGatewayRole: iam.Role;

  constructor(scope: Construct, id: string, props: SprsSecurityStackProps) {
    super(scope, id, props);

    const { projectConfig } = props;

    // KMS Encryption Key
    this.encryptionKey = new kms.Key(this, 'SprsEncryptionKey', {
      alias: `${projectConfig.projectName}-${projectConfig.environment}-key`,
      description: 'KMS key for SPRS data encryption',
      enableKeyRotation: true,
      keyUsage: kms.KeyUsage.ENCRYPT_DECRYPT,
      keySpec: kms.KeySpec.SYMMETRIC_DEFAULT,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // Cognito User Pool
    this.userPool = new cognito.UserPool(this, 'SprsUserPool', {
      userPoolName: `${projectConfig.projectName}-${projectConfig.environment}-users`,
      selfSignUpEnabled: false, // Admin creates users
      signInAliases: {
        email: true,
        phone: true,
      },
      standardAttributes: {
        email: {
          required: true,
          mutable: true,
        },
        phoneNumber: {
          required: false,
          mutable: true,
        },
        givenName: {
          required: true,
          mutable: true,
        },
        familyName: {
          required: true,
          mutable: true,
        },
      },
      customAttributes: {
        hospitalId: new cognito.StringAttribute({ mutable: true }),
        role: new cognito.StringAttribute({ mutable: true }),
        department: new cognito.StringAttribute({ mutable: true }),
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // User Pool Client
    this.userPoolClient = new cognito.UserPoolClient(this, 'SprsUserPoolClient', {
      userPool: this.userPool,
      userPoolClientName: `${projectConfig.projectName}-${projectConfig.environment}-client`,
      generateSecret: false,
      authFlows: {
        adminUserPassword: true,
        userPassword: true,
        userSrp: true,
      },
      oAuth: {
        flows: {
          authorizationCodeGrant: true,
          implicitCodeGrant: true,
        },
        scopes: [
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.PROFILE,
        ],
        callbackUrls: [
          `https://${projectConfig.domainName}/auth/callback`,
          'http://localhost:3000/auth/callback',
        ],
        logoutUrls: [
          `https://${projectConfig.domainName}/auth/logout`,
          'http://localhost:3000/auth/logout',
        ],
      },
    });

    // Lambda Execution Role
    this.lambdaExecutionRole = new iam.Role(this, 'SprsLambdaExecutionRole', {
      roleName: `${projectConfig.projectName}-${projectConfig.environment}-lambda-execution`,
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });

    // Add custom policies for Lambda functions
    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'dynamodb:GetItem',
          'dynamodb:PutItem',
          'dynamodb:UpdateItem',
          'dynamodb:DeleteItem',
          'dynamodb:Query',
          'dynamodb:Scan',
        ],
        resources: [`arn:aws:dynamodb:${this.region}:${this.account}:table/${projectConfig.projectName}-*`],
      })
    );

    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          's3:GetObject',
          's3:PutObject',
          's3:DeleteObject',
          's3:ListBucket',
        ],
        resources: [
          `arn:aws:s3:::${projectConfig.projectName}-${projectConfig.environment}-*`,
          `arn:aws:s3:::${projectConfig.projectName}-${projectConfig.environment}-*/*`,
        ],
      })
    );

    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'kms:Decrypt',
          'kms:GenerateDataKey',
          'kms:Encrypt',
        ],
        resources: [this.encryptionKey.keyArn],
      })
    );

    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'textract:DetectDocumentText',
          'textract:AnalyzeDocument',
        ],
        resources: ['*'],
      })
    );

    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'comprehendmedical:DetectEntities',
          'comprehendmedical:DetectPHI',
        ],
        resources: ['*'],
      })
    );

    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'rekognition:CompareFaces',
          'rekognition:DetectFaces',
        ],
        resources: ['*'],
      })
    );

    this.lambdaExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'sns:Publish',
        ],
        resources: [`arn:aws:sns:${this.region}:${this.account}:${projectConfig.projectName}-*`],
      })
    );

    // API Gateway Role
    this.apiGatewayRole = new iam.Role(this, 'SprsApiGatewayRole', {
      roleName: `${projectConfig.projectName}-${projectConfig.environment}-api-gateway`,
      assumedBy: new iam.ServicePrincipal('apigateway.amazonaws.com'),
    });

    // CloudWatch Logs Group
    const logGroup = new logs.LogGroup(this, 'SprsLogGroup', {
      logGroupName: `/aws/${projectConfig.projectName}/${projectConfig.environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Outputs
    new cdk.CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      description: 'Cognito User Pool ID',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-user-pool-id`,
    });

    new cdk.CfnOutput(this, 'UserPoolClientId', {
      value: this.userPoolClient.userPoolClientId,
      description: 'Cognito User Pool Client ID',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-user-pool-client-id`,
    });

    new cdk.CfnOutput(this, 'EncryptionKeyArn', {
      value: this.encryptionKey.keyArn,
      description: 'KMS Encryption Key ARN',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-encryption-key-arn`,
    });

    new cdk.CfnOutput(this, 'LambdaExecutionRoleArn', {
      value: this.lambdaExecutionRole.roleArn,
      description: 'Lambda Execution Role ARN',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-lambda-execution-role-arn`,
    });
  }
}