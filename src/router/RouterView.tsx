import {Route, Routes} from "react-router-dom";
import {Spinner} from "@fluentui/react-components";
import * as React from "react";
import Router from "./Config";

const routeFallback: React.JSX.Element = <div style={{
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: '100%',
    minHeight: '12rem'
}}>
    <Spinner/>
</div>;

const RouterView: React.FC = (): React.JSX.Element => {
    return (
        <React.Suspense fallback={routeFallback}>
            <Routes>
                {
                    Router.map((Ri) => {
                        return (
                            <Route
                                key={Ri.path}
                                path={Ri.path}
                                element={<Ri.template/>}
                            />
                        );
                    })
                }
            </Routes>
        </React.Suspense>
    );
};

export default RouterView;
