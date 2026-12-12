import {isAndroid} from '../../android';
import {Component, ChangeDetectionStrategy} from '@angular/core';
import {ActivatedRoute, RouterLink} from "@angular/router";
import {HomeComponent} from "../home.component";
import {SharedModule} from "../../shared/shared.module";
import {ExternalLinkDirective} from "../../shared/directives";

@Component({
    selector: 'app-nav-more',
    imports: [
        RouterLink,
        SharedModule,
        ExternalLinkDirective
    ],
    templateUrl: './nav-more.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './nav-more.component.scss'
})
export class NavMoreComponent {
    readonly repo = isAndroid() ? 'https://github.com/danzig666/dev-manager-desktop/releases'
        : 'https://github.com/webosbrew/dev-manager-desktop/';
    homeRoute: ActivatedRoute | null;
    readonly appVersion: string;

    constructor(
        public route: ActivatedRoute,
        public parent: HomeComponent,
    ) {
        this.homeRoute = route.parent;
        this.appVersion = parent.appVersion;
    }
}
