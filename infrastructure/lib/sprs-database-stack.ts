import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as opensearch from 'aws-cdk-lib/aws-opensearchservice';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';

export interface SprsDatabaseStackProps extends cdk.StackProps {
  projectConfig: {
    projectName: string;
    environment: string;
    domainName: string;
    maxAzs: number;
  };
}

export class SprsDatabaseStack extends cdk.Stack {
  public readonly patientsTable: dynamodb.Table;
  public readonly documentsTable: dynamodb.Table;
  public readonly usersTable: dynamodb.Table;
  public readonly auditTable: dynamodb.Table;
  public readonly openSearchDomain: opensearch.Domain;

  constructor(scope: Construct, id: string, props: SprsDatabaseStackProps) {
    super(scope, id, props);

    const { projectConfig } = props;

    // Patients Table
    this.patientsTable = new dynamodb.Table(this, 'SprsPatientsTable', {
      tableName: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
      partitionKey: {
        name: 'patientId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'hospitalId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      pointInTimeRecovery: true,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
    });

    // Add Global Secondary Indexes for efficient querying
    this.patientsTable.addGlobalSecondaryIndex({
      indexName: 'HospitalIdIndex',
      partitionKey: {
        name: 'hospitalId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'registrationDate',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.patientsTable.addGlobalSecondaryIndex({
      indexName: 'PhoneNumberIndex',
      partitionKey: {
        name: 'phoneNumber',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.patientsTable.addGlobalSecondaryIndex({
      indexName: 'NationalIdIndex',
      partitionKey: {
        name: 'nationalId',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Documents Table
    this.documentsTable = new dynamodb.Table(this, 'SprsDocumentsTable', {
      tableName: `${projectConfig.projectName}-${projectConfig.environment}-documents`,
      partitionKey: {
        name: 'documentId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'patientId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      pointInTimeRecovery: true,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
    });

    // Add GSI for documents
    this.documentsTable.addGlobalSecondaryIndex({
      indexName: 'PatientIdIndex',
      partitionKey: {
        name: 'patientId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'uploadDate',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.documentsTable.addGlobalSecondaryIndex({
      indexName: 'DocumentTypeIndex',
      partitionKey: {
        name: 'documentType',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'uploadDate',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Users Table
    this.usersTable = new dynamodb.Table(this, 'SprsUsersTable', {
      tableName: `${projectConfig.projectName}-${projectConfig.environment}-users`,
      partitionKey: {
        name: 'userId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      pointInTimeRecovery: true,
    });

    // Add GSI for users
    this.usersTable.addGlobalSecondaryIndex({
      indexName: 'HospitalIdIndex',
      partitionKey: {
        name: 'hospitalId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'role',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.usersTable.addGlobalSecondaryIndex({
      indexName: 'EmailIndex',
      partitionKey: {
        name: 'email',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Audit Table
    this.auditTable = new dynamodb.Table(this, 'SprsAuditTable', {
      tableName: `${projectConfig.projectName}-${projectConfig.environment}-audit`,
      partitionKey: {
        name: 'timestamp',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'userId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      timeToLiveAttribute: 'ttl',
    });

    // Add GSI for audit
    this.auditTable.addGlobalSecondaryIndex({
      indexName: 'UserIdIndex',
      partitionKey: {
        name: 'userId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'timestamp',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.auditTable.addGlobalSecondaryIndex({
      indexName: 'ActionIndex',
      partitionKey: {
        name: 'action',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'timestamp',
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // OpenSearch Domain
    const openSearchAccessPolicy = new iam.PolicyDocument({
      statements: [
        new iam.PolicyStatement({
          effect: iam.Effect.ALLOW,
          principals: [new iam.AnyPrincipal()],
          actions: ['es:*'],
          resources: [`arn:aws:es:${this.region}:${this.account}:domain/${projectConfig.projectName}-${projectConfig.environment}-search/*`],
          conditions: {
            IpAddress: {
              'aws:SourceIp': ['0.0.0.0/0'], // Restrict this in production
            },
          },
        }),
      ],
    });

    this.openSearchDomain = new opensearch.Domain(this, 'SprsOpenSearchDomain', {
      domainName: `${projectConfig.projectName}-${projectConfig.environment}-search`,
      version: opensearch.EngineVersion.OPENSEARCH_2_5,
      capacity: {
        dataNodes: 1,
        dataNodeInstanceType: 't3.small.search', // Free tier eligible
      },
      ebs: {
        volumeSize: 10,
        volumeType: cdk.aws_ec2.EbsDeviceVolumeType.GP3,
      },
      zoneAwareness: {
        enabled: false, // Single AZ for cost optimization
      },
      encryptionAtRest: {
        enabled: true,
      },
      nodeToNodeEncryption: {
        enabled: true,
      },
      enforceHttps: true,
      fineGrainedAccessControl: {
        masterUserArn: `arn:aws:iam::${this.account}:user/admin`, // Change to your admin user
      },
      accessPolicies: [openSearchAccessPolicy],
      logging: {
        slowSearchLogEnabled: true,
        slowIndexLogEnabled: true,
        appLogEnabled: true,
        auditLogEnabled: true,
      },
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // CloudWatch Log Group for OpenSearch
    const openSearchLogGroup = new logs.LogGroup(this, 'SprsOpenSearchLogGroup', {
      logGroupName: `/aws/opensearch/${projectConfig.projectName}-${projectConfig.environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Outputs
    new cdk.CfnOutput(this, 'PatientsTableName', {
      value: this.patientsTable.tableName,
      description: 'DynamoDB Patients Table Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-patients-table-name`,
    });

    new cdk.CfnOutput(this, 'DocumentsTableName', {
      value: this.documentsTable.tableName,
      description: 'DynamoDB Documents Table Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-documents-table-name`,
    });

    new cdk.CfnOutput(this, 'UsersTableName', {
      value: this.usersTable.tableName,
      description: 'DynamoDB Users Table Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-users-table-name`,
    });

    new cdk.CfnOutput(this, 'AuditTableName', {
      value: this.auditTable.tableName,
      description: 'DynamoDB Audit Table Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-audit-table-name`,
    });

    new cdk.CfnOutput(this, 'OpenSearchDomainName', {
      value: this.openSearchDomain.domainName,
      description: 'OpenSearch Domain Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-opensearch-domain-name`,
    });

    new cdk.CfnOutput(this, 'OpenSearchEndpoint', {
      value: this.openSearchDomain.domainEndpoint,
      description: 'OpenSearch Domain Endpoint',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-opensearch-endpoint`,
    });

    new cdk.CfnOutput(this, 'OpenSearchDashboardUrl', {
      value: `https://${this.openSearchDomain.domainEndpoint}/_dashboards/`,
      description: 'OpenSearch Dashboard URL',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-opensearch-dashboard-url`,
    });
  }
}