# Power Pages - SPA - Car Sales Website

This project uses [Angular CLI](https://github.com/angular/angular-cli) 22 and the `@angular/build` application builder.

This is an angular implementation of [car-sales-website](../react/) converted using GitHub Copilot.

This is a modern web application for managing car sales, inventory, and customer information.

## Screenshot

![Angular car sales dashboard screenshot](screenshot.png)

## Pre-requisites

Use Node.js 22.22.3+, 24.15.0+, or 26+ as specified in `package.json`.
Run CLI commands through `npx ng` to use the project's installed version.

## Installation

1. Clone the repository:

    ```bash
    git clone https://github.com/microsoft/power-pages-samples
    cd samples/spa/apps/car-sales-website/angular/
    ```

1. Install dependencies:

    ```powershell
    npm install
    ```

## Development server

The Angular 22 CLI no longer depends on `pacote`, which brought in vulnerable `tar` releases.
The application builder and Vitest replace the webpack/Karma tooling that depended on vulnerable `glob`, `terser`, `http-proxy-middleware`, and `websocket-driver` releases.

To start a local development server, run:

```powershell
npm start
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```powershell
npx ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```powershell
npx ng generate --help
```

## Building

To build the project run:

```powershell
npm run build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

Run the unit tests with [Vitest](https://vitest.dev/) through Angular's unit-test builder:

```powershell
npm test -- --watch=false
```

Tests use jsdom and do not require a Chrome installation.
Use `npm test -- --watch` to rerun tests while editing.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```powershell
npx ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Running on Power Pages

Below steps will help you run this app in Power Pages.

### Setup

1. Install [Microsoft Power Platform CLI](https://learn.microsoft.com/power-platform/developer/cli/introduction?tabs=windows#install-microsoft-power-platform-cli). (Version should be >= 1.44.2)
1. Allow `*.js` files by removing it from `Blocked Attachments` in `Privacy + Security` settings for your environment from Power Pages Admin Center.
1. Open a terminal and cd into `car-sales-website/angular` folder.
1. Run `pac auth create --environment <Environment URL>` to login to your environment.

### Uploading site to Power Pages

1. Open a terminal and cd into `car-sales-website/angular` folder.
1. Run `npm run build` to build the code.
1. Run `pac pages upload-code-site --rootPath .` to upload the site to Power Pages.
1. Go to Power Pages home and click on **Inactive sites**.
1. You should see **Car Sales Management** site listed there. Click on **Reactivate** to proceed.
1. Once the site is activated, click on **Preview** to see it running on Power Pages.
1. Additionally, install [Power Platform Tools VS Code extension](https://aka.ms/power-platform-vscode) to easily upload the site in future iterations with a single click from within VS Code.

**Note:** Please login to the site to see **Sales Leads** page.

## Project Structure

```plaintext
car-sales-website/
├── .powerpages-site/       # Power Pages specific configuration
├── public/                 # Public assets
│   └── favicon.ico
├── src/                    # Main source code
│   ├── app/                # Angular application code
│   │   ├── components/     # Reusable UI components
│   │   │   ├── auth-button/
│   │   │   ├── layout/
│   │   │   └── theme-toggle/
│   │   ├── guards/         # Route guards for authentication
│   │   ├── pages/          # Application pages/routes
│   │   │   ├── customers/
│   │   │   ├── dashboard/
│   │   │   ├── inventory/
│   │   │   ├── sales/
│   │   │   └── sales-leads/
│   │   ├── services/       # Data and authentication services
│   │   │   └── auth/
│   │   ├── app.component.ts
│   │   └── app.routes.ts
│   ├── assets/             # Static assets
│   ├── favicon.ico
│   ├── index.html          # Main HTML template
│   ├── main.ts             # Application entry point
│   └── styles.scss         # Global styles
├── angular.json            # Angular CLI configuration
├── package.json            # Dependencies and scripts
├── powerpages.config.json  # Power Pages configuration
├── tsconfig.json           # TypeScript configuration
└── README.md               # Project documentation
```

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## License

MIT
