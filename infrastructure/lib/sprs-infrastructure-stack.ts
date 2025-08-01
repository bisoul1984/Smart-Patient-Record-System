import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as iot from 'aws-cdk-lib/aws-iot';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as path from 'path';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';

export interface SprsInfrastructureStackProps extends cdk.StackProps {
  projectConfig: {
    projectName: string;
    environment: string;
    domainName: string;
    maxAzs: number;
  };
}

export class SprsInfrastructureStack extends cdk.Stack {
  public readonly iotCore: iot.CfnThing;
  public readonly eventBus: events.EventBus;
  public readonly backupFunction: lambdaNodejs.NodejsFunction;
  public readonly syncFunction: lambdaNodejs.NodejsFunction;

  constructor(scope: Construct, id: string, props: SprsInfrastructureStackProps) {
    super(scope, id, props);

    const { projectConfig } = props;

    // IoT Core Thing for edge devices
    this.iotCore = new iot.CfnThing(this, 'SprsIoTCore', {
      thingName: `${projectConfig.projectName}-${projectConfig.environment}-edge-device`,
      attributePayload: {
        attributes: {
          environment: projectConfig.environment,
          hospital: 'main-hospital',
          location: 'ethiopia',
        },
      },
    });

    // IoT Policy
    const iotPolicy = new iot.CfnPolicy(this, 'SprsIoTPolicy', {
      policyName: `${projectConfig.projectName}-${projectConfig.environment}-iot-policy`,
      policyDocument: {
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: [
              'iot:Connect',
              'iot:Publish',
              'iot:Subscribe',
              'iot:Receive',
            ],
            Resource: '*',
            Condition: {
              StringEquals: {
                'iot:Connection.Thing.ThingName': this.iotCore.thingName,
              },
            },
          },
        ],
      },
    });

    // Attach policy to thing
    new iot.CfnPolicyPrincipalAttachment(this, 'SprsIoTPolicyAttachment', {
      policyName: iotPolicy.policyName!,
      principal: `arn:aws:iot:${this.region}:${this.account}:thing/${this.iotCore.thingName}`,
    });

    // EventBridge Bus for system events
    this.eventBus = new events.EventBus(this, 'SprsEventBus', {
      eventBusName: `${projectConfig.projectName}-${projectConfig.environment}-events`,
    });

    // Event Rules
    // Patient Registration Event Rule
    const patientRegistrationRule = new events.Rule(this, 'SprsPatientRegistrationRule', {
      eventBus: this.eventBus,
      ruleName: `${projectConfig.projectName}-${projectConfig.environment}-patient-registration`,
      eventPattern: {
        source: ['sprs.patient'],
        detailType: ['PatientRegistered'],
      },
      description: 'Triggered when a new patient is registered',
    });

    // Document Processing Event Rule
    const documentProcessingRule = new events.Rule(this, 'SprsDocumentProcessingRule', {
      eventBus: this.eventBus,
      ruleName: `${projectConfig.projectName}-${projectConfig.environment}-document-processing`,
      eventPattern: {
        source: ['sprs.document'],
        detailType: ['DocumentProcessed'],
      },
      description: 'Triggered when a document is processed',
    });

    // Backup Function
    this.backupFunction = new lambdaNodejs.NodejsFunction(this, 'SprsBackupFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-backup`,
      entry: path.join(__dirname, '../../backend/src/functions/backup.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.minutes(15),
      memorySize: 1024,
      environment: {
        PATIENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
        DOCUMENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-documents`,
        USERS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-users`,
        BACKUP_BUCKET: `${projectConfig.projectName}-${projectConfig.environment}-backup-${this.account}`,
        ENVIRONMENT: projectConfig.environment,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // Sync Function for edge devices
    this.syncFunction = new lambdaNodejs.NodejsFunction(this, 'SprsSyncFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-sync`,
      entry: path.join(__dirname, '../../backend/src/functions/sync.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.minutes(10),
      memorySize: 512,
      environment: {
        PATIENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
        DOCUMENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-documents`,
        IOT_ENDPOINT: `https://iot.${this.region}.amazonaws.com`,
        ENVIRONMENT: projectConfig.environment,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // Add IoT permissions to sync function
    this.syncFunction.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'iot:Publish',
          'iot:Subscribe',
          'iot:Receive',
        ],
        resources: ['*'],
      })
    );

    // EventBridge Scheduler for automated backups
    const backupSchedule = new events.Rule(this, 'SprsBackupSchedule', {
      ruleName: `${projectConfig.projectName}-${projectConfig.environment}-backup-schedule`,
      schedule: events.Schedule.cron({
        minute: '0',
        hour: '2', // 2 AM daily
        day: '*',
        month: '*',
        year: '*',
      }),
      description: 'Daily backup schedule',
    });

    backupSchedule.addTarget(
      new targets.LambdaFunction(this.backupFunction)
    );

    // EventBridge Scheduler for data sync
    const syncSchedule = new events.Rule(this, 'SprsSyncSchedule', {
      ruleName: `${projectConfig.projectName}-${projectConfig.environment}-sync-schedule`,
      schedule: events.Schedule.cron({
        minute: '*/15', // Every 15 minutes
        hour: '*',
        day: '*',
        month: '*',
        year: '*',
      }),
      description: 'Data sync schedule for edge devices',
    });

    syncSchedule.addTarget(
      new targets.LambdaFunction(this.syncFunction)
    );

    // Add targets to event rules
    patientRegistrationRule.addTarget(
      new targets.LambdaFunction(this.backupFunction)
    );

    documentProcessingRule.addTarget(
      new targets.LambdaFunction(this.backupFunction)
    );

    // CloudWatch Log Group for infrastructure
    const infrastructureLogGroup = new logs.LogGroup(this, 'SprsInfrastructureLogGroup', {
      logGroupName: `/aws/infrastructure/${projectConfig.projectName}/${projectConfig.environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Custom Resource for initial data setup
    const setupFunction = new lambdaNodejs.NodejsFunction(this, 'SprsSetupFunction', {
      functionName: `${projectConfig.projectName}-${projectConfig.environment}-setup`,
      entry: path.join(__dirname, '../../backend/src/functions/setup.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_18_X,
      timeout: cdk.Duration.minutes(5),
      memorySize: 256,
      environment: {
        PATIENTS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
        USERS_TABLE: `${projectConfig.projectName}-${projectConfig.environment}-users`,
        OPENSEARCH_ENDPOINT: `https://${projectConfig.projectName}-${projectConfig.environment}-search.${this.region}.es.amazonaws.com`,
        ENVIRONMENT: projectConfig.environment,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2020',
      },
    });

    // Outputs
    new cdk.CfnOutput(this, 'IoTCoreThingName', {
      value: this.iotCore.thingName,
      description: 'IoT Core Thing Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-iot-thing-name`,
    });

    new cdk.CfnOutput(this, 'IoTCoreEndpoint', {
      value: `https://iot.${this.region}.amazonaws.com`,
      description: 'IoT Core Endpoint',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-iot-endpoint`,
    });

    new cdk.CfnOutput(this, 'EventBusName', {
      value: this.eventBus.eventBusName,
      description: 'EventBridge Bus Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-event-bus-name`,
    });

    new cdk.CfnOutput(this, 'EventBusArn', {
      value: this.eventBus.eventBusArn,
      description: 'EventBridge Bus ARN',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-event-bus-arn`,
    });

    new cdk.CfnOutput(this, 'BackupFunctionName', {
      value: this.backupFunction.functionName,
      description: 'Backup Lambda Function Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-backup-function-name`,
    });

    new cdk.CfnOutput(this, 'SyncFunctionName', {
      value: this.syncFunction.functionName,
      description: 'Sync Lambda Function Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-sync-function-name`,
    });

    new cdk.CfnOutput(this, 'SetupFunctionName', {
      value: setupFunction.functionName,
      description: 'Setup Lambda Function Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-setup-function-name`,
    });
  }
}