import { importProvidersFrom, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { provideRouter } from '@angular/router';
import { routes } from './app/app.routes';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';

bootstrapApplication(AppComponent, {
    providers: [
        // Keep existing async callbacks zone-driven: https://angular.dev/guide/zoneless
        provideZoneChangeDetection(),
        provideRouter(routes),
        importProvidersFrom(BrowserAnimationsModule)
    ]
}).catch(err => console.error(err));
