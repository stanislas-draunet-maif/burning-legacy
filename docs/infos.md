Pour info, gha Action qui deploie en automatique sur recette et manuellement sur prod.

Dans ce projet, le deploiement est forcement manuel.


```yaml
name: Deploy to GLAUDE

on:
  workflow_run:
    workflows:
      - Build and Publish Docker Image
    types:
      - completed
  workflow_dispatch:
    inputs:
      target:
        description: Environnement cible
        required: true
        type: choice
        options:
          - recette
          - production
        default: recette
      image_tag:
        description: Tag de l'image GHCR à déployer
        required: true
        default: latest
        type: string

permissions:
  contents: read
  id-token: write

env:
  REGISTRY_URL: ghcr.io
  ACA_RESOURCE_GROUP: rg-glaude-xp-maifinno
  ACA_CONTAINERAPPS_ENV: aca-glaude-xp-maifinno
  APP_NAME: burning-legacy

jobs:
  deploy:
    name: Deploy Container App
    if: >-
      github.event_name == 'workflow_dispatch' ||
      (github.event.workflow_run.conclusion == 'success' &&
       github.event.workflow_run.head_branch == 'main' &&
       github.event.workflow_run.head_repository.full_name == github.repository &&
       (github.event.workflow_run.event == 'push' || github.event.workflow_run.event == 'workflow_dispatch'))
    runs-on: ubuntu-latest
    environment: ${{ github.event_name == 'workflow_dispatch' && inputs.target || 'recette' }}

    steps:
      - name: Resolve deployment settings
        id: settings
        shell: bash
        env:
          EVENT_NAME: ${{ github.event_name }}
          TARGET: ${{ inputs.target }}
          INPUT_IMAGE_TAG: ${{ inputs.image_tag }}
          BUILD_SHA: ${{ github.event.workflow_run.head_sha }}
          IMAGE_REPOSITORY: ${{ github.repository }}
        run: |
          set -euo pipefail

          if [[ "$EVENT_NAME" == "workflow_dispatch" ]]; then
            target="$TARGET"
            image_tag="$INPUT_IMAGE_TAG"
          else
            target="recette"
            image_tag="sha-${BUILD_SHA:0:7}"
          fi

          case "$target" in
            recette) container_app_name="${APP_NAME}-re7" ;;
            production) container_app_name="$APP_NAME" ;;
            *) echo "Cible inconnue: $target" >&2; exit 1 ;;
          esac

          if [[ ! "$image_tag" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]]; then
            echo "Tag d'image invalide: $image_tag" >&2
            exit 1
          fi

          echo "container_app_name=$container_app_name" >> "$GITHUB_OUTPUT"
          echo "image_to_deploy=${REGISTRY_URL}/${IMAGE_REPOSITORY,,}:$image_tag" >> "$GITHUB_OUTPUT"

      - name: Azure Login
        uses: azure/login@v3
        with:
          client-id: ${{ secrets.GLAUDE_CLUSTER_UAI_LOGIN_CLIENT_ID }}
          tenant-id: ${{ secrets.GLAUDE_CLUSTER_UAI_LOGIN_TENANT_ID }}
          subscription-id: ${{ secrets.GLAUDE_CLUSTER_UAI_LOGIN_SUBSCRIPTION_ID }}

      - name: Deploy image to Azure Container Apps
        uses: azure/container-apps-deploy-action@v2
        with:
          imageToDeploy: ${{ steps.settings.outputs.image_to_deploy }}
          registryUrl: ${{ env.REGISTRY_URL }}
          registryUsername: ${{ secrets.GHCR_USERNAME }}
          registryPassword: ${{ secrets.GHCR_TOKEN }}
          containerAppName: ${{ steps.settings.outputs.container_app_name }}
          resourceGroup: ${{ env.ACA_RESOURCE_GROUP }}
          containerAppEnvironment: ${{ env.ACA_CONTAINERAPPS_ENV }}
          targetPort: 8080
          ingress: external
          disableTelemetry: true

```